import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  type CustomTestEntry,
  readCustomTests,
  removeCustomTest,
  updateCustomTest,
} from './customTests';

const entry = (id: string, input = ''): CustomTestEntry => ({ id, input, expected: '' });

function room(...entries: unknown[]) {
  const doc = new Y.Doc();
  const tests = doc.getArray<CustomTestEntry>('customTests');
  tests.push(entries as CustomTestEntry[]);
  return { doc, tests, read: () => readCustomTests(tests.toArray()) };
}

describe('custom tests', () => {
  it('edits and removes the chosen case even when malformed entries come before it', () => {
    const { tests, read } = room({ id: 1 }, null, entry('a', 'one'), entry('b', 'two'));
    updateCustomTest(tests, 'a', { input: 'changed' });
    expect(read()).toEqual([entry('a', 'changed'), entry('b', 'two')]);
    removeCustomTest(tests, 'a');
    expect(read()).toEqual([entry('b', 'two')]);
  });

  it('shows one case after two people edit it at the same moment', () => {
    const ada = room(entry('a'), entry('b', 'other'));
    const grace = room();
    Y.applyUpdate(grace.doc, Y.encodeStateAsUpdate(ada.doc));

    updateCustomTest(ada.tests, 'a', { input: 'from Ada' });
    updateCustomTest(grace.tests, 'a', { input: 'from Grace' });
    Y.applyUpdate(grace.doc, Y.encodeStateAsUpdate(ada.doc));
    Y.applyUpdate(ada.doc, Y.encodeStateAsUpdate(grace.doc));

    expect(ada.read().map((c) => c.id)).toEqual(['a', 'b']);
    expect(grace.read()).toEqual(ada.read());

    updateCustomTest(ada.tests, 'a', { input: 'agreed' });
    expect(ada.tests.toArray()).toEqual([entry('a', 'agreed'), entry('b', 'other')]);
    removeCustomTest(ada.tests, 'a');
    expect(ada.tests.toArray()).toEqual([entry('b', 'other')]);
  });

  it('ignores an edit to a case someone else just removed', () => {
    const { tests, read } = room(entry('a'));
    updateCustomTest(tests, 'gone', { input: 'late' });
    expect(read()).toEqual([entry('a')]);
  });
});
