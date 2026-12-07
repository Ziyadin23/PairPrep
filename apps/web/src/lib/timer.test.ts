import { describe, expect, it } from 'vitest';
import { formatClock, freshTimer, pause, remainingMs, start } from './timer';

describe('shared timer', () => {
  it('counts down only while running', () => {
    let t = freshTimer(60_000);
    expect(remainingMs(t, 1_000)).toBe(60_000);
    t = start(t, 1_000);
    expect(remainingMs(t, 11_000)).toBe(50_000);
    t = pause(t, 11_000);
    expect(remainingMs(t, 99_000)).toBe(50_000);
    t = start(t, 100_000);
    expect(remainingMs(t, 120_000)).toBe(30_000);
  });

  it('stops at zero and restarts from the full duration', () => {
    let t = start(freshTimer(10_000), 0);
    expect(remainingMs(t, 60_000)).toBe(0);
    t = start(t, 60_000);
    expect(remainingMs(t, 61_000)).toBe(9_000);
  });

  it('formats minutes and seconds, rounding up', () => {
    expect(formatClock(45 * 60_000)).toBe('45:00');
    expect(formatClock(61_001)).toBe('01:02');
    expect(formatClock(0)).toBe('00:00');
  });
});
