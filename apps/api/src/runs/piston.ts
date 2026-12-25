import {
  getLanguage,
  type LanguageId,
  LIMITS,
  type RunResult,
  type RunStatus,
  truncateUtf8,
} from '@pairprep/shared';

/** One stage (compile or run) of a Piston v2 execute response. */
export interface PistonStage {
  stdout: string;
  stderr: string;
  code: number | null;
  signal: string | null;
  status?: string | null;
  message?: string | null;
  memory?: number | null;
  wall_time?: number | null;
  cpu_time?: number | null;
}

export interface PistonResponse {
  language: string;
  version: string;
  compile?: PistonStage;
  run?: PistonStage;
}

export interface ExecuteRequest {
  language: LanguageId;
  code: string;
  stdin?: string;
}

/** Piston refuses larger requests (code and stdin together, as JSON). It has no setting for this. */
export const PISTON_MAX_REQUEST_BYTES = 100 * 1024;

/** Noise Piston appends to stderr when it kills a process for too much output. */
const SANDBOX_NOISE = /^Sandbox keeper received fatal signal \d+\n?/gm;

/** Builds the Piston execute request with PairPrep's limits. */
export function buildPistonRequest(req: ExecuteRequest) {
  const language = getLanguage(req.language);
  if (!language) throw new Error(`Unsupported language ${req.language}`);
  return {
    language: language.piston,
    version: '*',
    files: [{ name: language.file, content: req.code }],
    stdin: req.stdin ?? '',
    run_timeout: LIMITS.runTimeoutMs,
    run_cpu_time: LIMITS.runTimeoutMs,
    compile_timeout: LIMITS.compileTimeoutMs,
    compile_cpu_time: LIMITS.compileTimeoutMs,
    run_memory_limit: LIMITS.runMemoryBytes,
    compile_memory_limit: LIMITS.compileMemoryBytes,
  };
}

/** Turns Piston's response into PairPrep's result, enforcing the output cap again. */
export function mapPistonResponse(response: PistonResponse): RunResult {
  const compile = response.compile;
  if (
    compile &&
    (compile.code !== 0 ||
      compile.status === 'TO' ||
      compile.status === 'OL' ||
      compile.status === 'EL' ||
      compile.status === 'XX')
  ) {
    return finish(compile, compileStatusOf(compile));
  }
  const run = response.run;
  if (!run) {
    return {
      status: 'INTERNAL_ERROR',
      stdout: '',
      stderr: 'The runner returned no result.',
      exitCode: null,
      signal: null,
      durationMs: 0,
      truncated: false,
    };
  }
  return finish(run, statusOf(run));
}

function compileStatusOf(stage: PistonStage): RunStatus {
  switch (stage.status) {
    case 'TO':
      return 'TIMEOUT';
    case 'OL':
    case 'EL':
      return 'OUTPUT_LIMIT';
    case 'XX':
      return 'INTERNAL_ERROR';
  }
  const killed = stage.signal === 'SIGKILL' || stage.code === 137;
  if (killed && (stage.memory ?? 0) >= LIMITS.compileMemoryBytes * 0.95) return 'MEMORY_LIMIT';
  return 'COMPILE_ERROR';
}

function statusOf(stage: PistonStage): RunStatus {
  switch (stage.status) {
    case 'TO':
      return 'TIMEOUT';
    case 'OL':
    case 'EL':
      return 'OUTPUT_LIMIT';
    case 'XX':
      return 'INTERNAL_ERROR';
  }
  const killed = stage.signal === 'SIGKILL' || stage.code === 137;
  if (killed && (stage.memory ?? 0) >= LIMITS.runMemoryBytes * 0.95) return 'MEMORY_LIMIT';
  if (stage.code !== 0 || stage.signal) return 'RUNTIME_ERROR';
  return 'OK';
}

function finish(stage: PistonStage, status: RunStatus): RunResult {
  const stdout = truncateUtf8(stage.stdout ?? '', LIMITS.outputMaxBytes);
  const stderr = truncateUtf8(
    (stage.stderr ?? '').replace(SANDBOX_NOISE, ''),
    LIMITS.outputMaxBytes,
  );
  return {
    status,
    stdout: stdout.text,
    stderr: stderr.text,
    exitCode: stage.code,
    signal: stage.signal,
    durationMs: Math.round(stage.wall_time ?? 0),
    truncated: stdout.truncated || stderr.truncated || status === 'OUTPUT_LIMIT',
  };
}
