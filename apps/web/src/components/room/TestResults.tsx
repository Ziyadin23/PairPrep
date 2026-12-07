'use client';

import type { RunStatus, SharedOutput } from '@pairprep/shared';

const CASE_STATUS: Partial<Record<RunStatus, string>> = {
  OK: 'Wrong answer',
  RUNTIME_ERROR: 'Runtime error',
  COMPILE_ERROR: 'Did not compile',
  TIMEOUT: 'Took longer than 5 s',
  OUTPUT_LIMIT: 'Too much output',
  MEMORY_LIMIT: 'Used too much memory',
  REJECTED: 'Not run',
  INTERNAL_ERROR: 'Runner error',
};

/** Per-case results of a test submission. Example cases show their details; hidden ones don't. */
export function TestResults({ output }: { output: SharedOutput & { kind: 'test' } }) {
  const { result } = output;
  const allPassed = result.passed === result.total;
  const firstFailure = result.cases.find((c) => !c.passed && !c.hidden && c.status !== 'REJECTED');
  const compileError = result.cases.find((c) => c.status === 'COMPILE_ERROR');

  return (
    <div className="flex flex-col gap-3 font-sans">
      <p className="flex flex-wrap items-baseline gap-x-3 text-sm text-slate-400">
        <span
          className={`text-base font-semibold ${allPassed ? 'text-emerald-300' : 'text-rose-300'}`}
          data-testid="tests-summary"
        >
          {result.passed} of {result.total} tests passed
        </span>
        <span>run by {output.by}</span>
      </p>

      <ol className="flex flex-wrap gap-1.5" aria-label="Test cases">
        {result.cases.map((c) => (
          <li
            key={c.index}
            className={`rounded px-2 py-0.5 text-xs font-medium ${
              c.passed
                ? 'bg-marker-green/15 text-emerald-300'
                : c.status === 'REJECTED'
                  ? 'bg-slate-700/50 text-slate-400'
                  : 'bg-marker-red/20 text-rose-300'
            }`}
            title={c.passed ? `Passed in ${c.durationMs} ms` : (CASE_STATUS[c.status] ?? c.status)}
            data-testid="test-case"
            data-passed={c.passed}
          >
            {c.hidden ? `Hidden ${c.index + 1}` : `Example ${c.index + 1}`}
            <span className="sr-only">{c.passed ? ' passed' : ' failed'}</span>
          </li>
        ))}
      </ol>

      {compileError?.actual || compileError?.stderr ? (
        <pre className="font-mono text-[13px] whitespace-pre-wrap text-rose-300">
          {compileError.stderr || compileError.actual}
        </pre>
      ) : firstFailure ? (
        <div className="grid gap-2 font-mono text-[13px] sm:grid-cols-3">
          <Detail label={`Example ${firstFailure.index + 1} input`} text={firstFailure.input} />
          <Detail label="Expected" text={firstFailure.expected} />
          <Detail
            label={
              CASE_STATUS[firstFailure.status] === 'Wrong answer'
                ? 'Your output'
                : CASE_STATUS[firstFailure.status]!
            }
            text={firstFailure.stderr || firstFailure.actual || '(nothing)'}
            tone="bad"
          />
        </div>
      ) : !allPassed ? (
        <p className="text-sm text-slate-400">
          The examples pass, but some hidden tests fail. Think about edge cases and large inputs.
        </p>
      ) : null}
    </div>
  );
}

function Detail({ label, text, tone }: { label: string; text?: string; tone?: 'bad' }) {
  return (
    <div className="min-w-0 rounded bg-panel-raised p-2">
      <p className="mb-1 font-sans text-xs text-slate-400">{label}</p>
      <pre
        className={`max-h-32 overflow-auto whitespace-pre-wrap ${tone === 'bad' ? 'text-rose-300' : ''}`}
      >
        {text}
      </pre>
    </div>
  );
}
