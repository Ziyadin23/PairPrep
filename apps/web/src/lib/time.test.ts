import { expect, it } from 'vitest';
import { formatAgo } from './time';

it('describes how long ago something happened', () => {
  const now = Date.UTC(2026, 0, 10);
  const minute = 60_000;
  expect(formatAgo(now, now)).toBe('just now');
  expect(formatAgo(now - 59_000, now)).toBe('just now');
  expect(formatAgo(now - minute, now)).toBe('1 minute ago');
  expect(formatAgo(now - 3 * 60 * minute, now)).toBe('3 hours ago');
  expect(formatAgo(now - 24 * 60 * minute, now)).toBe('1 day ago');
  expect(formatAgo(now - 9 * 24 * 60 * minute, now)).toBe('9 days ago');
  // A clock that was moved back must not produce "in 5 minutes".
  expect(formatAgo(now + 5 * minute, now)).toBe('just now');
});
