import { describe, expect, it } from 'vitest';
import { isRunBusy, runBusyRemainingMs, STALE_RUN_MS } from './runState';

describe('runState', () => {
  it('treats a recent run as busy and computes remaining staleness window', () => {
    const running = { by: 'Ada', at: 100_000, kind: 'run' as const };
    expect(isRunBusy(running, 100_000)).toBe(true);
    expect(runBusyRemainingMs(running, 100_000)).toBe(STALE_RUN_MS);
    expect(runBusyRemainingMs(running, 130_000)).toBe(STALE_RUN_MS - 30_000);
  });

  it('clears once the staleness limit elapses', () => {
    const running = { by: 'Ada', at: 100_000, kind: 'test' as const };
    expect(isRunBusy(running, 100_000 + STALE_RUN_MS - 1)).toBe(true);
    expect(isRunBusy(running, 100_000 + STALE_RUN_MS)).toBe(false);
    expect(runBusyRemainingMs(running, 100_000 + STALE_RUN_MS + 5_000)).toBe(0);
  });

  it('rejects implausibly far future timestamps so a peer cannot lock the runner', () => {
    const forged = { by: 'Mallory', at: 1_000_000_000, kind: 'test' as const };
    expect(isRunBusy(forged, 100_000)).toBe(false);
    // Small clock skew (within tolerance) is still respected.
    const slightSkew = { by: 'Ada', at: 105_000, kind: 'run' as const };
    expect(isRunBusy(slightSkew, 100_000)).toBe(true);
  });

  it('handles missing or malformed timestamps safely', () => {
    expect(isRunBusy(undefined, 100_000)).toBe(false);
    expect(isRunBusy({ by: 'Ada', at: Number.NaN, kind: 'run' }, 100_000)).toBe(false);
  });
});
