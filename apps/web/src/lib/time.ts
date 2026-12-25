const UNITS = [
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
] as const;

/** How long before `now` something happened, for example "3 hours ago" or "1 day ago". */
export function formatAgo(then: number, now: number): string {
  const elapsed = Math.max(0, now - then);
  for (const [unit, ms] of UNITS) {
    if (elapsed >= ms) {
      return new Intl.RelativeTimeFormat('en').format(-Math.floor(elapsed / ms), unit);
    }
  }
  return 'just now';
}
