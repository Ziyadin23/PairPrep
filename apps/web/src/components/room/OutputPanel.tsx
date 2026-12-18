'use client';

import {
  getLanguage,
  type LanguageId,
  type ResultAttestation,
  type RunResult,
  type RunStatus,
  type SharedOutput,
} from '@pairprep/shared';
import { useState } from 'react';
import type { RunningState } from '@/lib/useRunner';
import { useVerifiedResult } from '@/lib/useVerified';
import { TestResults } from './TestResults';

const STATUS: Record<RunStatus, { label: string; tone: 'ok' | 'bad' | 'warn' }> = {
  OK: { label: 'Finished', tone: 'ok' },
  WRONG_ANSWER: { label: 'Wrong answer', tone: 'bad' },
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
  localError,
  synced = true,
  activeProblemSlug,
  currentCodeSha256,
  shortcutHint = 'Ctrl+Enter',
  onClear,
}: {
  roomId: string;
  running: RunningState | undefined;
  busy: boolean;
  latest: SharedOutput | undefined;
  localError?: string | null;
  synced?: boolean;
  activeProblemSlug?: string;
  currentCodeSha256?: string | null;
  shortcutHint?: string;
  onClear?: () => void;
}) {
  return (
    <section
      aria-label="Output"
      className="flex h-full min-h-0 flex-col bg-panel text-slate-200"
      data-testid="output-panel"
    >
      <div className="min-h-0 flex-1 overflow-auto px-4 py-3 font-mono text-[13px] leading-5">
        {localError && (
          <p
            role="alert"
            className="mb-3 rounded border border-rose-400/30 bg-rose-500/10 px-3 py-2 font-sans text-sm text-rose-200"
            data-testid="output-error"
          >
            {localError}
          </p>
        )}
        {busy && running ? (
          <p className="text-slate-300" role="status" data-testid="output-running">
            {running.by} is {running.kind === 'test' ? 'running the tests' : 'running the code'}…
          </p>
        ) : !latest ? (
          !localError && (
            <p className="font-sans text-sm text-slate-400">
              Press Run (or {shortcutHint}) to run the code. Everyone in the room sees the output.
            </p>
          )
        ) : latest.kind === 'error' ? (
          <p className="font-sans text-sm text-rose-300" data-testid="output-error">
            {latest.message}
          </p>
        ) : (
          <VerifiedResult
            signed={'signed' in latest ? latest.signed : undefined}
            roomId={roomId}
            synced={synced}
            activeProblemSlug={activeProblemSlug}
            currentCodeSha256={currentCodeSha256}
            onClear={onClear}
          />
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
function VerifiedResult({
  signed,
  roomId,
  synced,
  activeProblemSlug,
  currentCodeSha256,
  onClear,
}: {
  signed: unknown;
  roomId: string;
  synced: boolean;
  activeProblemSlug?: string;
  currentCodeSha256?: string | null;
  onClear?: () => void;
}) {
  const verified = useVerifiedResult(signed, roomId, synced);
  if (verified.status === 'checking') return null;
  if (verified.status === 'unavailable') {
    return (
      <p className="font-sans text-sm text-slate-400" role="status">
        Could not reach the server to check this result. It will appear when the connection is back.
      </p>
    );
  }
  if (verified.status === 'invalid') {
    return (
      <p className="font-sans text-sm text-amber-300" role="alert" data-testid="output-unverified">
        This result was not produced by the PairPrep runner for this room, so it is not shown. Run
        the code again to see real output.
      </p>
    );
  }
  const attestation = verified.value;
  const codeEdited =
    Boolean(attestation.codeSha256) &&
    Boolean(currentCodeSha256) &&
    attestation.codeSha256 !== currentCodeSha256;
  const problemMismatch =
    attestation.type === 'test' &&
    Boolean(activeProblemSlug) &&
    attestation.result.problemSlug !== activeProblemSlug;

  return (
    <div className="flex flex-col gap-2.5">
      <AttestationNotices
        attestation={attestation}
        codeEdited={codeEdited}
        problemMismatch={problemMismatch}
      />
      {attestation.type === 'run' ? (
        <RunOutput
          by={attestation.by}
          at={attestation.at}
          language={attestation.language}
          result={attestation.result}
          onClear={onClear}
        />
      ) : (
        <TestResults
          by={attestation.by}
          at={attestation.at}
          result={attestation.result}
          isCustom={attestation.type === 'custom-test'}
          onClear={onClear}
        />
      )}
    </div>
  );
}

function AttestationNotices({
  attestation,
  codeEdited,
  problemMismatch,
}: {
  attestation: ResultAttestation;
  codeEdited: boolean;
  problemMismatch: boolean;
}) {
  if (!codeEdited && !problemMismatch) return null;
  return (
    <div className="flex flex-wrap gap-2 font-sans text-xs">
      {problemMismatch && attestation.type === 'test' && (
        <span
          className="rounded bg-amber-500/20 px-2 py-0.5 text-amber-200"
          data-testid="output-problem-mismatch"
        >
          Result is for {attestation.result.problemSlug}, not the selected problem
        </span>
      )}
      {codeEdited && (
        <span
          className="rounded bg-slate-700/70 px-2 py-0.5 text-slate-300"
          data-testid="output-code-edited"
        >
          Code edited since this run
        </span>
      )}
    </div>
  );
}

function formatRunTime(at: number): string {
  if (!Number.isFinite(at)) return '';
  const d = new Date(at);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function RunOutput({
  by,
  at,
  language,
  result,
  onClear,
}: {
  by: string;
  at: number;
  language: LanguageId;
  result: RunResult;
  onClear?: () => void;
}) {
  const status = STATUS[result.status];
  const [copied, setCopied] = useState(false);
  const timeLabel = formatRunTime(at);

  const copyOutput = async () => {
    const combined = [result.stdout, result.stderr].filter(Boolean).join('\n');
    try {
      await navigator.clipboard.writeText(combined);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore if clipboard unavailable.
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-xs text-slate-300">
        <span className="sr-only" role="status" aria-live="polite">
          {status.label} in {result.durationMs} milliseconds
        </span>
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
          {timeLabel ? ` at ${timeLabel}` : ''}
        </span>
        <div className="ml-auto flex items-center gap-2">
          {(result.stdout || result.stderr) && (
            <button
              type="button"
              onClick={copyOutput}
              className="rounded px-1.5 py-0.5 text-xs text-slate-300 hover:bg-panel-line hover:text-white"
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
          )}
          {onClear && (
            <button
              type="button"
              onClick={onClear}
              className="rounded px-1.5 py-0.5 text-xs text-slate-300 hover:bg-panel-line hover:text-white"
            >
              Clear
            </button>
          )}
        </div>
      </div>
      {result.stdout && (
        <div className="flex flex-col gap-1">
          {result.stderr && (
            <span className="font-sans text-[11px] uppercase tracking-wide text-slate-400">
              stdout
            </span>
          )}
          <pre className="break-words whitespace-pre-wrap" data-testid="run-stdout">
            {result.stdout}
          </pre>
        </div>
      )}
      {result.stderr && (
        <div className="flex flex-col gap-1">
          <span className="font-sans text-[11px] uppercase tracking-wide text-rose-300">
            stderr
          </span>
          <pre className="break-words whitespace-pre-wrap text-rose-300" data-testid="run-stderr">
            {result.stderr}
          </pre>
        </div>
      )}
      {!result.stdout && !result.stderr && (
        <p className="font-sans text-sm text-slate-400">The program printed nothing.</p>
      )}
      {result.truncated && (
        <p className="font-sans text-xs text-amber-300">Output was cut off at 64 KB.</p>
      )}
    </div>
  );
}
