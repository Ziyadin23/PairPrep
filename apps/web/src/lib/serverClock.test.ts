import { describe, expect, it } from 'vitest';
import { estimateOffset } from './serverClock';

describe('estimateOffset', () => {
  it('is zero without samples', () => {
    expect(estimateOffset([])).toBe(0);
  });

  it('assumes the server read its clock halfway through the round trip', () => {
    // Local clock 1000..1100; the server said 61050, so it is 60 s ahead.
    expect(estimateOffset([{ sentAt: 1000, receivedAt: 1100, serverNow: 61_050 }])).toBe(60_000);
    // A browser clock that is ahead gives a negative offset.
    expect(estimateOffset([{ sentAt: 5000, receivedAt: 5020, serverNow: 2010 }])).toBe(-3000);
  });

  it('uses the sample with the shortest round trip', () => {
    const offset = estimateOffset([
      { sentAt: 0, receivedAt: 900, serverNow: 10_100 }, // slow: suggests 9650
      { sentAt: 1000, receivedAt: 1020, serverNow: 11_010 }, // fast: 10000
      { sentAt: 2000, receivedAt: 2400, serverNow: 12_000 }, // slow: suggests 9800
    ]);
    expect(offset).toBe(10_000);
  });
});
