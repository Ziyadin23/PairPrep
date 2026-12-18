/**
 * Normalizes a client IP for rate-limit bucketing:
 * - strips IPv4-mapped IPv6 prefixes (`::ffff:1.2.3.4` -> `1.2.3.4`)
 * - collapses IPv6 addresses to their `/64` prefix so rotating host bits in a
 *   residential /64 allocation cannot bypass IP rate limits.
 */
export function normalizeClientIp(raw: string | undefined): string {
  if (!raw) return 'unknown';
  const ip = raw.trim().toLowerCase();
  if (ip.startsWith('::ffff:')) return ip.slice(7);
  if (!ip.includes(':')) return ip;

  // Expand IPv6 shorthand (`::`) into 8 hextets and keep the first 4 (/64).
  const [left, right] = ip.split('::');
  const leftParts = left ? left.split(':').filter(Boolean) : [];
  const rightParts = right ? right.split(':').filter(Boolean) : [];
  const missing = Math.max(0, 8 - leftParts.length - rightParts.length);
  const full = [...leftParts, ...Array<string>(missing).fill('0'), ...rightParts].slice(0, 8);
  if (full.length < 4) return ip;
  return `${full
    .slice(0, 4)
    .map((p) => p.padStart(4, '0'))
    .join(':')}::/64`;
}
