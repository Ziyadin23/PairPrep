import type { TimerState } from '@pairprep/shared';

export const DEFAULT_DURATION_MS = 45 * 60_000;

export function freshTimer(durationMs = DEFAULT_DURATION_MS): TimerState {
  return { durationMs, startedAt: null, remainingMs: durationMs };
}

export function remainingMs(timer: TimerState, now: number): number {
  if (timer.startedAt === null) return Math.max(0, timer.remainingMs);
  const elapsed = Math.max(0, now - timer.startedAt);
  return Math.max(0, timer.remainingMs - elapsed);
}

export function start(timer: TimerState, now: number): TimerState {
  const left = remainingMs(timer, now);
  return { ...timer, startedAt: now, remainingMs: left > 0 ? left : timer.durationMs };
}

export function pause(timer: TimerState, now: number): TimerState {
  return { ...timer, startedAt: null, remainingMs: remainingMs(timer, now) };
}

export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
