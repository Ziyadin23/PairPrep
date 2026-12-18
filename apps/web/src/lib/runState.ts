/** A run in progress, shared so that everyone sees the Run button is busy. */
export interface RunningState {
  by: string;
  at: number;
  kind: 'run' | 'test';
}

/** A run that has not finished after this long is treated as abandoned (for example, a closed tab). */
export const STALE_RUN_MS = 120_000;

/** Small future-clock tolerance so a peer cannot permanently lock the Run button with a future timestamp. */
const FUTURE_TOLERANCE_MS = 10_000;

/**
 * Returns how many milliseconds remain before `running` becomes stale, or `0`
 * if there is no active run or the timestamp is stale / implausibly far in the future.
 */
export function runBusyRemainingMs(running: RunningState | undefined, now: number): number {
  if (!running || typeof running.at !== 'number' || !Number.isFinite(running.at)) return 0;
  const age = now - running.at;
  if (age < -FUTURE_TOLERANCE_MS) return 0;
  if (age >= STALE_RUN_MS) return 0;
  return Math.max(1, STALE_RUN_MS - Math.max(0, age));
}

export function isRunBusy(running: RunningState | undefined, now: number): boolean {
  return runBusyRemainingMs(running, now) > 0;
}
