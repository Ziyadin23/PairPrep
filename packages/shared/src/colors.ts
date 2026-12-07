/** Cursor colours: distinct hues that stay readable on a dark editor background. */
export const PARTICIPANT_COLORS = [
  '#f97316',
  '#22c55e',
  '#3b82f6',
  '#e11d48',
  '#a855f7',
  '#14b8a6',
  '#eab308',
  '#ec4899',
] as const;

/** Picks a colour deterministically from a string such as a participant ID. */
export function colorFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return PARTICIPANT_COLORS[Math.abs(hash) % PARTICIPANT_COLORS.length]!;
}
