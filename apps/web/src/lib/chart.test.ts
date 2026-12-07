import { describe, expect, it } from 'vitest';
import { formatCount, formatDay, niceMax } from './chart';

describe('chart helpers', () => {
  it('rounds axis maxima up to 1, 2 or 5 × 10^n', () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(1)).toBe(1);
    expect(niceMax(3)).toBe(5);
    expect(niceMax(7)).toBe(10);
    expect(niceMax(12)).toBe(20);
    expect(niceMax(480)).toBe(500);
  });

  it('formats counts in full below 10,000 and compact above', () => {
    expect(formatCount(1284)).toBe('1,284');
    expect(formatCount(12_900)).toBe('12.9K');
  });

  it('formats days without shifting time zones', () => {
    expect(formatDay('2026-12-08')).toBe('Dec 8');
  });
});
