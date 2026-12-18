'use client';

import type { RunStatus, SubmissionResult, TestCaseResult } from '@pairprep/shared';
import { useEffect, useState } from 'react';
import { diffOutput, isWhitespaceOnlyDiff, visualizeWhitespace } from '@/lib/diff';

const CASE_STATUS: Partial<Record<RunStatus, string>> = {
  OK: 'Wrong answer',
  WRONG_ANSWER: 'Wrong answer',
  RUNTIME_ERROR: 'Runtime error',
  COMPILE_ERROR: 'Did not compile',
  TIMEOUT: 'Took longer than 5 s',
  OUTPUT_LIMIT: 'Too much output',
  MEMORY_LIMIT: 'Used too much memory',
  REJECTED: 'Not run',
  INTERNAL_ERROR: 'Runner error',
};

function defaultSelectedIndex(cases: TestCaseResult[]): number | null {
  const firstVisibleFail = cases.find((c) => !c.passed && !c.hidden && c.status !== 'REJECTED');
  if (firstVisibleFail) return firstVisibleFail.index;
  const firstHiddenFail = cases.find((c) => !c.passed && c.status !== 'REJECTED');
  if (firstHiddenFail) return firstHiddenFail.index;
  return cases[0]?.index ?? null;
}

function formatTime(at?: number): string {
  if (typeof at !== 'number' || !Number.isFinite(at)) return '';
  const d = new Date(at);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/**
 * Interactive per-case inspector for problem submissions and custom test runs.
 * Clicking any case pill displays its timing, status, and (for visible cases)
 * input, expected/actual outputs, and inline character diff.
 */
export function TestResults({
  by,
  at,
  result,
  isCustom = false,
  onClear,
}: {
  by: string;
  at?: number;
  result: SubmissionResult;
  isCustom?: boolean;
  onClear?: () => void;
}) {
  const allPassed = result.passed === result.total;
  const compileError = result.cases.find((c) => c.status === 'COMPILE_ERROR');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(() =>
    defaultSelectedIndex(result.cases),
  );

  useEffect(() => {
    setSelectedIndex(defaultSelectedIndex(result.cases));
  }, [result]);

  const selected = result.cases.find((c) => c.index === selectedIndex) ?? null;
  const labelFor = (c: TestCaseResult) =>
    c.hidden
      ? `Hidden ${c.index + 1}`
      : isCustom
        ? `Case ${c.index + 1}`
        : `Example ${c.index + 1}`;
  const timeLabel = formatTime(at);

  return (
    <div className="flex flex-col gap-3 font-sans">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-slate-300">
        <span className="sr-only" role="status" aria-live="polite">
          {result.passed} of {result.total} tests passed.
        </span>
        <span
          className={`text-base font-semibold ${allPassed ? 'text-emerald-300' : 'text-rose-300'}`}
          data-testid="tests-summary"
        >
          {result.passed} of {result.total} {isCustom ? 'custom tests' : 'tests'} passed
        </span>
        <span className="text-xs text-slate-400">
          run by {by}
          {timeLabel ? ` at ${timeLabel}` : ''}
        </span>
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className="ml-auto rounded px-1.5 py-0.5 text-xs text-slate-300 hover:bg-panel-line hover:text-white"
          >
            Clear
          </button>
        )}
      </div>

      <ol className="flex flex-wrap gap-1.5" aria-label="Test cases">
        {result.cases.map((c) => {
          const isSelected = selected?.index === c.index;
          const srStatus = c.passed
            ? ' passed'
            : c.status === 'REJECTED'
              ? ' not run'
              : ` failed (${CASE_STATUS[c.status] ?? c.status})`;
          return (
            <li key={c.index} data-testid="test-case" data-passed={c.passed}>
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedIndex(c.index)}
                className={`flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium transition-colors ${
                  c.passed
                    ? 'bg-marker-green/15 text-emerald-300 hover:bg-marker-green/25'
                    : c.status === 'REJECTED'
                      ? 'bg-slate-700/50 text-slate-300 hover:bg-slate-700/80'
                      : 'bg-marker-red/20 text-rose-300 hover:bg-marker-red/30'
                } ${isSelected ? 'ring-1 ring-slate-200' : ''}`}
                title={
                  c.passed ? `Passed in ${c.durationMs} ms` : (CASE_STATUS[c.status] ?? c.status)
                }
              >
                <span aria-hidden="true">
                  {c.passed ? '✓' : c.status === 'REJECTED' ? '–' : '✕'}
                </span>
                <span>{labelFor(c)}</span>
                {c.status !== 'REJECTED' && (
                  <span className="text-[11px] opacity-75 tabular-nums">{c.durationMs} ms</span>
                )}
                <span className="sr-only">{srStatus}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {compileError?.actual || compileError?.stderr ? (
        <pre className="font-mono text-[13px] whitespace-pre-wrap text-rose-300">
          {compileError.stderr || compileError.actual}
        </pre>
      ) : selected ? (
        selected.hidden ? (
          <div
            className="rounded bg-panel-raised p-3 text-sm text-slate-300"
            data-testid="hidden-case-detail"
          >
            <p className="font-medium text-slate-100">
              {labelFor(selected)}:{' '}
              <span className={selected.passed ? 'text-emerald-300' : 'text-rose-300'}>
                {selected.passed
                  ? `Passed in ${selected.durationMs} ms`
                  : (CASE_STATUS[selected.status] ?? selected.status)}
              </span>
            </p>
            {!selected.passed && (
              <p className="mt-1 text-xs text-slate-400">
                Hidden test inputs and expected outputs stay on the server. Think about edge cases,
                time complexity, and large inputs.
              </p>
            )}
          </div>
        ) : (
          <VisibleCaseDetail label={labelFor(selected)} tc={selected} />
        )
      ) : null}
    </div>
  );
}

function VisibleCaseDetail({ label, tc }: { label: string; tc: TestCaseResult }) {
  const actualRaw = (tc.actual ?? '').trimEnd();
  const expectedRaw = (tc.expected ?? '').trimEnd();
  const showDiff =
    !tc.passed && tc.status === 'OK' && tc.expected !== undefined && actualRaw !== expectedRaw;
  const whitespaceDiff = showDiff && isWhitespaceOnlyDiff(expectedRaw, actualRaw);
  const diffParts = showDiff ? diffOutput(expectedRaw, actualRaw) : [];

  return (
    <div className="flex flex-col gap-2" data-testid="case-detail">
      <div className="grid gap-2 font-mono text-[13px] sm:grid-cols-3">
        <Detail label={`${label} input`} text={tc.input || '(empty)'} />
        <Detail
          label="Expected"
          text={tc.expected !== undefined ? tc.expected : '(any exit 0 output)'}
        />
        <Detail
          label={
            tc.passed
              ? 'Your output'
              : CASE_STATUS[tc.status] === 'Wrong answer'
                ? 'Your output'
                : (CASE_STATUS[tc.status] ?? tc.status)
          }
          text={tc.stderr || tc.actual || '(nothing)'}
          tone={tc.passed ? 'ok' : 'bad'}
        />
      </div>

      {showDiff && (
        <div className="rounded bg-panel-raised p-2 font-mono text-[13px]" data-testid="case-diff">
          <p className="mb-1 flex items-center justify-between font-sans text-xs text-slate-300">
            <span>Diff (red = expected, green = yours)</span>
            {whitespaceDiff && (
              <span className="text-amber-300">Whitespace difference (· = space, ↵ = newline)</span>
            )}
          </p>
          <pre className="max-h-32 overflow-auto break-words whitespace-pre-wrap">
            {diffParts.map((part, idx) => {
              const display = whitespaceDiff ? visualizeWhitespace(part.text) : part.text;
              if (part.kind === 'del') {
                return (
                  <del
                    key={idx}
                    className="rounded-xs bg-rose-500/25 px-0.5 text-rose-200 line-through"
                  >
                    {display}
                  </del>
                );
              }
              if (part.kind === 'add') {
                return (
                  <ins
                    key={idx}
                    className="rounded-xs bg-emerald-500/25 px-0.5 text-emerald-200 no-underline"
                  >
                    {display}
                  </ins>
                );
              }
              return <span key={idx}>{display}</span>;
            })}
          </pre>
        </div>
      )}
    </div>
  );
}

function Detail({ label, text, tone }: { label: string; text?: string; tone?: 'ok' | 'bad' }) {
  return (
    <div className="min-w-0 rounded bg-panel-raised p-2">
      <p className="mb-1 font-sans text-xs text-slate-300">{label}</p>
      <pre
        className={`max-h-32 overflow-auto break-words whitespace-pre-wrap ${
          tone === 'bad' ? 'text-rose-300' : tone === 'ok' ? 'text-emerald-200' : ''
        }`}
      >
        {text}
      </pre>
    </div>
  );
}
