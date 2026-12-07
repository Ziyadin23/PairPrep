'use client';

import { getLanguage, type RunResult, type RunStatus, type SharedOutput } from '@pairprep/shared';
import type { RunningState } from '@/lib/useRunner';

const STATUS: Record<RunStatus, { label: string; tone: 'ok' | 'bad' | 'warn' }> = {
  OK: { label: 'Finished', tone: 'ok' },
  RUNTIME_ERROR: { label: 'Runtime error', tone: 'bad' },
  COMPILE_ERROR: { label: 'Did not compile', tone: 'bad' },
  TIMEOUT: { label: 'Stopped after 5 seconds', tone: 'warn' },
  OUTPUT_LIMIT: { label: 'Output cut off at 64 KB', tone: 'warn' },
  MEMORY_LIMIT: { label: 'Stopped: used more than 256 MB', tone: 'warn' },
  REJECTED: { label: 'Not run', tone: 'warn' },
  INTERNAL_ERROR: { label: 'Runner error', tone: 'bad' },
};

const TONE = {
  ok: 'bg-marker-green/15 text-emerald-300',
  bad: 'bg-marker-red/20 text-rose-300',
  warn: 'bg-amber-500/15 text-amber-300',
};

export function OutputPanel({
  running,
  busy,
  latest,
  children,
}: {
  running: RunningState | undefined;
  busy: boolean;
  latest: SharedOutput | undefined;
  /** Extra renderers, for example test results. */
  children?: (output: SharedOutput) => React.ReactNode;
}) {
  return (
    <section
      aria-label="Output"
      aria-live="polite"
      className="flex h-full min-h-0 flex-col bg-panel text-slate-200"
      data-testid="output-panel"
    >
      <div className="min-h-0 flex-1 overflow-auto px-4 py-3 font-mono text-[13px] leading-5">
        {busy && running ? (
          <p className="text-slate-400" data-testid="output-running">
            {running.by} is {running.kind === 'test' ? 'running the tests' : 'running the code'}…
          </p>
        ) : !latest ? (
          <p className="font-sans text-sm text-slate-500">
            Press Run (or Ctrl+Enter) to run the code. Everyone in the room sees the output.
          </p>
        ) : latest.kind === 'error' ? (
          <p className="font-sans text-sm text-rose-300" data-testid="output-error">
            {latest.message}
          </p>
        ) : latest.kind === 'run' ? (
          <RunOutput output={latest} result={latest.result} />
        ) : (
          children?.(latest)
        )}
      </div>
    </section>
  );
}

function RunOutput({
  output,
  result,
}: {
  output: SharedOutput & { kind: 'run' };
  result: RunResult;
}) {
  const status = STATUS[result.status];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-xs text-slate-400">
        <span
          className={`rounded px-1.5 py-0.5 text-[12px] font-semibold ${TONE[status.tone]}`}
          data-testid="run-status"
          data-status={result.status}
        >
          {status.label}
        </span>
        {result.exitCode !== null && <span>Exit code {result.exitCode}</span>}
        <span>{result.durationMs} ms</span>
        <span>
          {getLanguage(output.language)?.label}, run by {output.by}
        </span>
      </div>
      {result.stdout && (
        <pre className="break-words whitespace-pre-wrap" data-testid="run-stdout">
          {result.stdout}
        </pre>
      )}
      {result.stderr && (
        <pre className="break-words whitespace-pre-wrap text-rose-300" data-testid="run-stderr">
          {result.stderr}
        </pre>
      )}
      {!result.stdout && !result.stderr && (
        <p className="font-sans text-sm text-slate-500">The program printed nothing.</p>
      )}
      {result.truncated && (
        <p className="font-sans text-xs text-amber-300">Output was cut off at 64 KB.</p>
      )}
    </div>
  );
}
