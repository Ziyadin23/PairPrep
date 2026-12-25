import { Inject, Injectable, Logger } from '@nestjs/common';
import { LIMITS, type RunResult, truncateUtf8 } from '@pairprep/shared';
import { type Message, transform } from 'esbuild';
import { APP_CONFIG, type AppConfig } from '../config';
import {
  buildPistonRequest,
  type ExecuteRequest,
  mapPistonResponse,
  PISTON_MAX_REQUEST_BYTES,
  type PistonResponse,
} from './piston';

/** HTTP timeout for one Piston call: compile + run limits plus headroom. */
const PISTON_HTTP_TIMEOUT_MS = 30_000;

/**
 * Sends code to Piston. This is the only place user code leaves the API, and
 * it only ever goes to the sandbox.
 */
@Injectable()
export class PistonClient {
  private readonly logger = new Logger(PistonClient.name);

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async execute(req: ExecuteRequest): Promise<RunResult> {
    if (req.language === 'typescript') {
      const stripped = await stripTypeScript(req.code);
      if ('error' in stripped) return compileError(stripped.error);
      req = { ...req, language: 'javascript', code: stripped.code };
    }
    const request = JSON.stringify(buildPistonRequest(req));
    if (Buffer.byteLength(request) > PISTON_MAX_REQUEST_BYTES) {
      return internalError('The code and its input are too large to run together.');
    }
    let res: Response;
    try {
      res = await fetch(`${this.config.PISTON_URL}/api/v2/execute`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: request,
        signal: AbortSignal.timeout(PISTON_HTTP_TIMEOUT_MS),
      });
    } catch (err) {
      this.logger.error(`Piston unreachable: ${String(err)}`);
      return internalError('The code runner is unavailable. Try again in a moment.');
    }
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      this.logger.error(`Piston returned ${res.status}: ${text.slice(0, 300)}`);
      if (/runtime is unknown/i.test(text)) {
        return internalError(
          'This language is not installed in the code runner yet. If PairPrep was just started, its runtimes may still be downloading; try again in a few minutes.',
        );
      }
      return internalError('The code runner could not run this code.');
    }
    let body: PistonResponse;
    try {
      body = (await res.json()) as PistonResponse;
    } catch (err) {
      this.logger.error(`Piston returned invalid response body: ${String(err)}`);
      return internalError('The code runner returned an invalid response.');
    }
    return mapPistonResponse(body);
  }

  private healthCache: { ok: boolean; at: number } | null = null;

  async isHealthy(): Promise<boolean> {
    const cacheMs = this.config.NODE_ENV === 'test' ? 0 : 5_000;
    if (cacheMs > 0 && this.healthCache && Date.now() - this.healthCache.at < cacheMs) {
      return this.healthCache.ok;
    }
    let ok = false;
    try {
      const res = await fetch(`${this.config.PISTON_URL}/api/v2/runtimes`, {
        signal: AbortSignal.timeout(2000),
      });
      ok = res.ok;
    } catch {
      ok = false;
    }
    if (cacheMs > 0) this.healthCache = { ok, at: Date.now() };
    return ok;
  }
}

/**
 * Removes TypeScript syntax asynchronously with esbuild (never executes user code).
 * Piston's own TypeScript runtime compiles for ES5 with no way to change it, which
 * breaks ordinary modern code such as iterating a Map.
 */
export async function stripTypeScript(code: string): Promise<{ code: string } | { error: string }> {
  try {
    const out = await transform(code, { loader: 'ts', format: 'cjs', target: 'node20' });
    return { code: out.code };
  } catch (err) {
    const errors = (err as { errors?: Message[] }).errors ?? [];
    const text = errors
      .map((e) => `main.ts:${e.location?.line ?? 0}:${e.location?.column ?? 0}: ${e.text}`)
      .join('\n');
    return { error: truncateUtf8(text || String(err), LIMITS.outputMaxBytes).text };
  }
}

export function compileErrorResult(message: string): RunResult {
  return compileError(message);
}

function compileError(message: string): RunResult {
  return {
    status: 'COMPILE_ERROR',
    stdout: '',
    stderr: message,
    exitCode: null,
    signal: null,
    durationMs: 0,
    truncated: false,
  };
}

function internalError(message: string): RunResult {
  return {
    status: 'INTERNAL_ERROR',
    stdout: '',
    stderr: message,
    exitCode: null,
    signal: null,
    durationMs: 0,
    truncated: false,
  };
}
