/**
 * A random id for chat messages. `crypto.randomUUID` exists only in secure
 * contexts (HTTPS or localhost), and PairPrep is often opened over plain HTTP on
 * a local network, so this falls back to `crypto.getRandomValues`, which works
 * everywhere.
 */
export function randomId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
