'use client';

import {
  getLanguage,
  type LanguageId,
  type RunResult,
  type RunStatus,
  type SharedOutput,
} from '@pairprep/shared';
import type { RunningState } from '@/lib/useRunner';
import { useVerifiedResult } from '@/lib/useVerified';
import { TestResults } from './TestResults';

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
  roomId,
  running,
  busy,
  latest,
}: {
  roomId: string;
  running: RunningState | undefined;
  busy: boolean;
  latest: SharedOutput | undefined;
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
        ) : (
          <VerifiedResult signed={'signed' in latest ? latest.signed : undefined} roomId={roomId} />
        )}
      </div>
    </section>
  );
}

/**
 * Shows a run or test result only if the API signed it for this room. Anyone
 * can write to the shared document, so an unsigned or altered result is not
 * shown as one.
 */
function VerifiedResult({ signed, roomId }: { signed: unknown; roomId: string }) {
  const verified = useVerifiedResult(signed, roomId);
  if (verified.status === 'checking') return null;
  if (verified.status === 'unavailable') {
    return (
      <p className="font-sans text-sm text-slate-500">
        Could not reach the server to check this result. It will appear when the connection is back.
      </p>
    );
  }
  if (verified.status === 'invalid') {
    return (
      <p className="font-sans text-sm text-amber-300" data-testid="output-unverified">
        This result was not produced by the PairPrep runner for this room, so it is not shown. Run
        the code again to see real output.
      </p>
    );
  }
  const attestation = verified.value;
  return attestation.type === 'run' ? (
    <RunOutput by={attestation.by} language={attestation.language} result={attestation.result} />
  ) : (
    <TestResults by={attestation.by} result={attestation.result} />
  );
}

function RunOutput({
  by,
  language,
  result,
}: {
  by: string;
  language: LanguageId;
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
          {getLanguage(language)?.label}, run by {by}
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
