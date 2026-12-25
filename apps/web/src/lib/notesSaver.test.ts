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

  it('retries automatically after a transient failure and sends newer text first', async () => {
    saver.change('one');
    vi.advanceTimersByTime(700);
    expect(calls.map((c) => c.content)).toEqual(['one']);

    calls[0]!.done.reject(new Error('offline'));
    await Promise.resolve();
    await Promise.resolve();
    expect(states.at(-1)).toBe('retrying');
    expect(saver.pending).toBe(true);

    // Backoff fires at 1s and retries 'one'.
    vi.advanceTimersByTime(1_000);
    expect(calls.map((c) => c.content)).toEqual(['one', 'one']);

    // Newer text arrives while retry is in flight and fails -> sends 'two' immediately.
    saver.change('two');
    calls[1]!.done.reject(new Error('offline'));
    await Promise.resolve();
    await Promise.resolve();
    expect(calls.map((c) => c.content)).toEqual(['one', 'one', 'two']);

    calls[2]!.done.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(states.at(-1)).toBe('saved');
    expect(saver.pending).toBe(false);
  });

  it('stops retrying on non-429 4xx errors', async () => {
    saver.change('bad');
    vi.advanceTimersByTime(700);
    calls[0]!.done.reject(Object.assign(new Error('Forbidden'), { status: 403 }));
    await Promise.resolve();
    await Promise.resolve();
    expect(states.at(-1)).toBe('error');

    vi.advanceTimersByTime(60_000);
    expect(calls).toHaveLength(1);
  });

  it('retries 429 rate-limit responses and stops timers when stopped', async () => {
    saver.change('busy');
    vi.advanceTimersByTime(700);
    calls[0]!.done.reject(Object.assign(new Error('Too Many Requests'), { status: 429 }));
    await Promise.resolve();
    await Promise.resolve();
    expect(states.at(-1)).toBe('retrying');

    saver.stop();
    // stop() flushes once with keepalive, then no further retry timers run.
    expect(calls).toHaveLength(2);
    calls[1]!.done.reject(new Error('closed'));
    await Promise.resolve();
    await Promise.resolve();
    vi.advanceTimersByTime(60_000);
    expect(calls).toHaveLength(2);
  });

  it('still knows the unsaved text after it was stopped', async () => {
    saver.change('first');
    vi.advanceTimersByTime(700);
    expect(saver.unsaved).toBe('first');
    calls[0]!.done.resolve();
    await vi.runAllTimersAsync();
    expect(saver.unsaved).toBeNull();

    saver.change('last words');
    saver.stop();
    calls[1]!.done.reject(Object.assign(new Error('Unauthorized'), { status: 401 }));
    await vi.runAllTimersAsync();
    expect(saver.unsaved).toBe('last words');
  });
});
