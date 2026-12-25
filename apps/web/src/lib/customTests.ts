import { LIMITS, truncateUtf8 } from '@pairprep/shared';
import type * as Y from 'yjs';

export interface CustomTestEntry {
  id: string;
  input: string;
  expected: string;
}

export const MAX_CUSTOM_TESTS = 10;

const isEntry = (value: unknown): value is CustomTestEntry => {
  const c = value as Partial<CustomTestEntry> | null;
  return (
    !!c &&
    typeof c === 'object' &&
    typeof c.id === 'string' &&
    typeof c.input === 'string' &&
    typeof c.expected === 'string'
  );
};

/**
 * The cases to show. The array is shared, so it can hold malformed entries, and
 * two people editing a case at the same moment leave two versions of it. Everyone
 * sees the same first one, and the next edit removes the other.
 */
export function readCustomTests(entries: readonly unknown[]): CustomTestEntry[] {
  const seen = new Set<string>();
  return entries.filter((entry): entry is CustomTestEntry => {
    if (!isEntry(entry) || seen.has(entry.id)) return false;
    seen.add(entry.id);
    return true;
  });
}

/** Deletes every version of a case and returns where the first one was, or -1. */
function deleteVersions(tests: Y.Array<CustomTestEntry>, id: string): number {
  let first = -1;
  const entries: unknown[] = tests.toArray();
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (!isEntry(entry) || entry.id !== id) continue;
    tests.delete(i, 1);
    first = i;
  }
  return first;
}

export function updateCustomTest(
  tests: Y.Array<CustomTestEntry>,
  id: string,
  patch: Partial<Pick<CustomTestEntry, 'input' | 'expected'>>,
): void {
  const current = readCustomTests(tests.toArray()).find((c) => c.id === id);
  if (!current) return;
  const next = { ...current, ...patch };
  tests.doc?.transact(() => {
    const index = deleteVersions(tests, id);
    tests.insert(index, [
      {
        id,
        input: truncateUtf8(next.input, LIMITS.stdinMaxBytes).text,
        expected: truncateUtf8(next.expected, LIMITS.outputMaxBytes).text,
      },
    ]);
  });
}

export function removeCustomTest(tests: Y.Array<CustomTestEntry>, id: string): void {
  tests.doc?.transact(() => deleteVersions(tests, id));
}
