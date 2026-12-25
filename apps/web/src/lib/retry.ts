import { ApiError } from './api';

const DELAYS_MS = [1_000, 2_000, 5_000, 10_000, 30_000];

/** True for failures that can pass by themselves: no network, a server that is down or starting, a rate limit. */
export function isTransient(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 0 || err.status === 429 || err.status >= 500);
}

/** Resolves after `ms`, or sooner if the browser comes back online or `signal` aborts. */
export function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      if (typeof window !== 'undefined') window.removeEventListener('online', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done);
    if (typeof window !== 'undefined') window.addEventListener('online', done);
  });
}

/**
 * Repeats `attempt` until it succeeds, waiting longer each time. Gives up on
 * errors that retrying cannot fix, and when `signal` aborts.
 */
export async function retryTransient<T>(
  attempt: () => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  for (let failures = 0; ; failures++) {
    try {
      return await attempt();
    } catch (err) {
      if (!isTransient(err) || signal?.aborted) throw err;
      const backoff = DELAYS_MS[Math.min(failures, DELAYS_MS.length - 1)]!;
      const asked = ((err as ApiError).retryAfterSeconds ?? 0) * 1_000;
      await pause(Math.max(backoff, asked), signal);
      if (signal?.aborted) throw err;
    }
  }
}
