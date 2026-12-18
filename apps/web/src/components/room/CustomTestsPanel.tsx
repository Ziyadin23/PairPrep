'use client';

import { LIMITS, type ProblemExample, truncateUtf8 } from '@pairprep/shared';
import type * as Y from 'yjs';
import { randomId } from '@/lib/id';
import { useYArray } from '@/lib/yhooks';

export interface CustomTestEntry {
  id: string;
  input: string;
  expected: string;
}

const MAX_CASES = 10;

/** Shared custom test cases synced in the room's Yjs doc, executed via POST /rooms/:id/custom-tests. */
export function CustomTestsPanel({
  customTests,
  examples,
  busy,
  onRunCustom,
}: {
  customTests: Y.Array<CustomTestEntry>;
  examples?: ProblemExample[];
  busy: boolean;
  onRunCustom: (cases: { input: string; expected?: string }[]) => void;
}) {
  const rawCases = useYArray(customTests);
  const cases = rawCases.filter(
    (c): c is CustomTestEntry =>
      !!c &&
      typeof c === 'object' &&
      typeof c.id === 'string' &&
      typeof c.input === 'string' &&
      typeof c.expected === 'string',
  );

  const addCase = () => {
    if (cases.length >= MAX_CASES) return;
    customTests.push([{ id: randomId(), input: '', expected: '' }]);
  };

  const importExamples = () => {
    if (!examples?.length || !customTests.doc) return;
    const roomLeft = MAX_CASES - cases.length;
    if (roomLeft <= 0) return;
    const toAdd = examples.slice(0, roomLeft).map((e) => ({
      id: randomId(),
      input: e.input,
      expected: e.output,
    }));
    customTests.push(toAdd);
  };

  const updateCase = (
    index: number,
    patch: Partial<Pick<CustomTestEntry, 'input' | 'expected'>>,
  ) => {
    const current = cases[index];
    if (!current || !customTests.doc) return;
    const next: CustomTestEntry = {
      ...current,
      input:
        patch.input !== undefined
          ? truncateUtf8(patch.input, LIMITS.stdinMaxBytes).text
          : current.input,
      expected:
        patch.expected !== undefined
          ? truncateUtf8(patch.expected, LIMITS.outputMaxBytes).text
          : current.expected,
    };
    customTests.doc.transact(() => {
      customTests.delete(index, 1);
      customTests.insert(index, [next]);
    });
  };

  const removeCase = (index: number) => {
    if (index < 0 || index >= cases.length) return;
    customTests.delete(index, 1);
  };

  const runAll = () => {
    if (cases.length === 0 || busy) return;
    onRunCustom(
      cases.map((c) => ({
        input: c.input,
        ...(c.expected.trim() !== '' ? { expected: c.expected } : {}),
      })),
    );
  };

  return (
    <div
      className="flex h-full min-h-0 flex-col bg-panel-raised text-slate-200"
      data-testid="custom-tests-panel"
    >
      <div className="flex flex-wrap items-center gap-1.5 border-b border-panel-line px-2.5 py-1.5 text-xs">
        <button
          type="button"
          onClick={addCase}
          disabled={cases.length >= MAX_CASES}
          className="rounded border border-panel-line bg-panel px-2 py-1 font-medium text-slate-200 hover:bg-panel-line disabled:opacity-45"
          data-testid="add-custom-test"
        >
          + Add case
        </button>
        {examples && examples.length > 0 && (
          <button
            type="button"
            onClick={importExamples}
            disabled={cases.length >= MAX_CASES}
            className="rounded px-2 py-1 text-slate-300 hover:bg-panel-line hover:text-white disabled:opacity-45"
          >
            Import examples
          </button>
        )}
        <button
          type="button"
          onClick={runAll}
          disabled={cases.length === 0 || busy}
          className="ml-auto rounded bg-marker-blue px-2.5 py-1 font-semibold text-white hover:bg-marker-blue-dark disabled:opacity-45"
          data-testid="run-custom-tests"
        >
          {busy ? 'Running…' : `Run (${cases.length})`}
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5 text-xs">
        {cases.length === 0 ? (
          <p className="text-slate-400">
            Add custom input/expected cases to test edge cases together (shared with the room).
          </p>
        ) : (
          cases.map((tc, index) => (
            <div
              key={tc.id}
              className="flex flex-col gap-1.5 rounded border border-panel-line bg-panel p-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-300">Case {index + 1}</span>
                <button
                  type="button"
                  onClick={() => removeCase(index)}
                  className="text-slate-400 hover:text-rose-300"
                  aria-label={`Remove custom case ${index + 1}`}
                >
                  Remove
                </button>
              </div>
              <label className="flex flex-col gap-0.5">
                <span className="text-[11px] text-slate-400">Input (stdin)</span>
                <textarea
                  rows={2}
                  spellCheck={false}
                  value={tc.input}
                  onChange={(e) => updateCase(index, { input: e.target.value })}
                  placeholder="Stdin lines..."
                  className="resize-y rounded border border-panel-line bg-panel-raised p-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-400"
                  data-testid={`custom-test-input-${index}`}
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[11px] text-slate-400">Expected output (optional)</span>
                <textarea
                  rows={1}
                  spellCheck={false}
                  value={tc.expected}
                  onChange={(e) => updateCase(index, { expected: e.target.value })}
                  placeholder="Leave blank to check exit code 0 only"
                  className="resize-y rounded border border-panel-line bg-panel-raised p-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-400"
                  data-testid={`custom-test-expected-${index}`}
                />
              </label>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
