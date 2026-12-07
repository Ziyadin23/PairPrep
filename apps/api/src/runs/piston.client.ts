import { Inject, Injectable, Logger } from '@nestjs/common';
import type { RunResult } from '@pairprep/shared';
import { APP_CONFIG, type AppConfig } from '../config';
import {
  buildPistonRequest,
  type ExecuteRequest,
  mapPistonResponse,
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
    let res: Response;
    try {
      res = await fetch(`${this.config.PISTON_URL}/api/v2/execute`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(buildPistonRequest(req)),
        signal: AbortSignal.timeout(PISTON_HTTP_TIMEOUT_MS),
      });
    } catch (err) {
      this.logger.error(`Piston unreachable: ${String(err)}`);
      return internalError('The code runner is unavailable. Try again in a moment.');
    }
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      this.logger.error(`Piston returned ${res.status}: ${text.slice(0, 300)}`);
      return internalError('The code runner could not run this code.');
    }
    return mapPistonResponse((await res.json()) as PistonResponse);
  }

  async isHealthy(): Promise<boolean> {
    try {
      const res = await fetch(`${this.config.PISTON_URL}/api/v2/runtimes`, {
        signal: AbortSignal.timeout(2000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }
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
