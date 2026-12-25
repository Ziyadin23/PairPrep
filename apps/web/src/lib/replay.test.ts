import type { HistoryEntry } from '@pairprep/shared';
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { MAX_GAP_MS, minimalEdit, ReplayTimeline, stepDelay } from './replay';

/** Records each edit of a document as a history entry, like the server's log. */
function record(edits: ((doc: Y.Doc) => void)[]): HistoryEntry[] {
  const doc = new Y.Doc();
  const entries: HistoryEntry[] = [];
  doc.on('update', (update: Uint8Array) => {
    entries.push({
      id: String(entries.length + 1),
      ts: 1_000 + entries.length * 500,
      update: btoa(String.fromCharCode(...update)),
    });
  });
  edits.forEach((edit) => edit(doc));
  return entries;
}

describe('ReplayTimeline', () => {
  const typed = 'def solve():\n    return 42\n';
  const entries = record([
    ...Array.from(typed, (ch, i) => (d: Y.Doc) => d.getText('code').insert(i, ch)),
    (d) => d.getMap('meta').set('language', 'python'),
    (d) => d.getText('code').delete(0, 4),
  ]);

  it('starts empty and ends with the final document', () => {
    const t = new ReplayTimeline(entries);
    expect(t.frameAt(0).code).toBe('');
    expect(t.frameAt(t.length)).toMatchObject({ code: typed.slice(4), language: 'python' });
  });

  it('seeks forwards and backwards to any step', () => {
    const t = new ReplayTimeline(entries);
    expect(t.frameAt(3).code).toBe('def');
    expect(t.frameAt(typed.length).code).toBe(typed);
    expect(t.frameAt(5).code).toBe('def s');
    expect(t.frameAt(1).code).toBe('d');
  });

  it('uses checkpoints for long histories', () => {
    const long = record(
      Array.from({ length: 600 }, (_, i) => (d: Y.Doc) => d.getText('code').insert(i, 'x')),
    );
    const t = new ReplayTimeline(long);
    expect(t.frameAt(600).code).toHaveLength(600);
    expect(t.frameAt(510).code).toHaveLength(510);
    expect(t.frameAt(260).code).toHaveLength(260);
  });

  it('reports the time of each step', () => {
    const t = new ReplayTimeline(entries);
    expect(t.timeAt(0)).toBe(1_000);
    expect(t.timeAt(2)).toBe(1_500);
  });
});

describe('stepDelay', () => {
  it('follows real time, divided by speed', () => {
    expect(stepDelay(0, 400, 1)).toBe(400);
    expect(stepDelay(0, 400, 4)).toBe(100);
  });

  it('caps long idle gaps', () => {
    expect(stepDelay(0, 60_000, 1)).toBe(MAX_GAP_MS);
  });
});

describe('minimalEdit', () => {
  it('finds the changed middle', () => {
    expect(minimalEdit('hello world', 'hello brave world')).toEqual({
      start: 6,
      end: 6,
      text: 'brave ',
    });
    expect(minimalEdit('abcdef', 'abef')).toEqual({ start: 2, end: 4, text: '' });
    expect(minimalEdit('same', 'same')).toEqual({ start: 4, end: 4, text: '' });
    expect(minimalEdit('', 'new')).toEqual({ start: 0, end: 0, text: 'new' });
  });

  it('never splits an emoji', () => {
    const apply = (before: string, after: string) => {
      const { start, end, text } = minimalEdit(before, after);
      for (const part of [before.slice(0, start), before.slice(end), text]) {
        // Throws if the text contains half a character.
        expect(() => encodeURIComponent(part)).not.toThrow();
      }
      return before.slice(0, start) + text + before.slice(end);
    };
    // These emoji share one half of their two-part encoding with the next.
    const texts = ['', 'a😀b', 'a😁b', '😀', '😀😀', '😀😁', '😁😀', '🐀', '😀🐀', 'a😀😁b', 'ab'];
    for (const before of texts) {
      for (const after of texts) expect(apply(before, after)).toBe(after);
    }
  });
});

describe('a room with malformed shared data', () => {
  it('leaves out what cannot be shown', () => {
    const entries = record([
      (d) => d.getArray<unknown>('chat').push([null, 7, { text: 1 }]),
      (d) =>
        d.getArray<unknown>('chat').push([{ id: 'm1', name: 'Ada', text: 'hi', color: '#000' }]),
      (d) => d.getMap('meta').set('problemSlug', { not: 'a string' }),
      (d) => d.getMap('meta').set('language', 5),
    ]);
    const frame = new ReplayTimeline(entries).frameAt(entries.length);
    expect(frame.chat.map((m) => m.text)).toEqual(['hi']);
    expect(frame.problemSlug).toBeUndefined();
    expect(frame.language).toBeUndefined();
  });
});
