import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotesSaver, type SaveState } from './notesSaver';

function deferred() {
  let resolve!: () => void;
  let reject!: (err: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('NotesSaver', () => {
  let calls: { content: string; done: ReturnType<typeof deferred> }[];
  let states: SaveState[];
  let saver: NotesSaver;

  beforeEach(() => {
    vi.useFakeTimers();
    calls = [];
    states = [];
    saver = new NotesSaver(
      (content) => {
        const done = deferred();
        calls.push({ content, done });
        return done.promise;
      },
      (s) => states.push(s),
      700,
    );
  });
  afterEach(() => vi.useRealTimers());

  it('saves once, after the last change', async () => {
    saver.change('a');
    saver.change('ab');
    vi.advanceTimersByTime(699);
    expect(calls).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(calls.map((c) => c.content)).toEqual(['ab']);
    calls[0]!.done.resolve();
    await vi.runAllTimersAsync();
    expect(states.at(-1)).toBe('saved');
  });

  it('never has two saves in flight, and sends the newest text last', async () => {
    saver.change('old');
    vi.advanceTimersByTime(700);
    saver.change('new');
    vi.advanceTimersByTime(700);
    // The first request is still in flight, so the second waits.
    expect(calls.map((c) => c.content)).toEqual(['old']);
    expect(saver.pending).toBe(true);

    calls[0]!.done.resolve();
    await vi.runAllTimersAsync();
    expect(calls.map((c) => c.content)).toEqual(['old', 'new']);
    expect(states.at(-1)).toBe('saving');

    calls[1]!.done.resolve();
    await vi.runAllTimersAsync();
    expect(states.at(-1)).toBe('saved');
    expect(saver.pending).toBe(false);
  });

  it('flush sends unsent text immediately', () => {
    saver.change('draft');
    saver.flush(true);
    expect(calls.map((c) => c.content)).toEqual(['draft']);
    saver.flush(true);
    expect(calls).toHaveLength(1);
  });

  it('reports an error, and still sends newer text after a failed save', async () => {
    saver.change('one');
    vi.advanceTimersByTime(700);
    saver.change('two');
    calls[0]!.done.reject(new Error('offline'));
    await vi.runAllTimersAsync();
    expect(calls.map((c) => c.content)).toEqual(['one', 'two']);
    calls[1]!.done.reject(new Error('offline'));
    await vi.runAllTimersAsync();
    expect(states.at(-1)).toBe('error');
  });
});
