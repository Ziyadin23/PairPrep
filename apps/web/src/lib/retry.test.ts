import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import { isTransient, retryTransient } from './retry';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('isTransient', () => {
  it('covers network errors, server errors and rate limits only', () => {
    for (const status of [0, 429, 500, 502, 503]) {
      expect(isTransient(new ApiError(status, ''))).toBe(true);
    }
    for (const status of [400, 401, 403, 404]) {
      expect(isTransient(new ApiError(status, ''))).toBe(false);
    }
    expect(isTransient(new Error('bug'))).toBe(false);
  });
});

describe('retryTransient', () => {
  it('waits longer after each failure and returns the first success', async () => {
    const attempt = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new ApiError(0, 'offline'))
      .mockRejectedValueOnce(new ApiError(502, 'starting'))
      .mockResolvedValue('joined');
    const result = retryTransient(attempt);
    await vi.advanceTimersByTimeAsync(999);
    expect(attempt).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(attempt).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2_000);
    await expect(result).resolves.toBe('joined');
    expect(attempt).toHaveBeenCalledTimes(3);
  });

  it('waits at least as long as the server asked', async () => {
    const attempt = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new ApiError(429, 'slow down', 7))
      .mockResolvedValue('joined');
    const result = retryTransient(attempt);
    await vi.advanceTimersByTimeAsync(6_999);
    expect(attempt).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toBe('joined');
  });

  it('gives up at once on an error that retrying cannot fix', async () => {
    const attempt = vi
      .fn<() => Promise<string>>()
      .mockRejectedValue(new ApiError(404, 'Room not found'));
    await expect(retryTransient(attempt)).rejects.toThrow('Room not found');
    expect(attempt).toHaveBeenCalledTimes(1);
  });

  it('stops when aborted', async () => {
    const controller = new AbortController();
    const attempt = vi.fn<() => Promise<string>>().mockRejectedValue(new ApiError(0, 'offline'));
    const result = retryTransient(attempt, controller.signal);
    const outcome = expect(result).rejects.toThrow('offline');
    await vi.advanceTimersByTimeAsync(500);
    controller.abort();
    await outcome;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(attempt).toHaveBeenCalledTimes(1);
  });
});
