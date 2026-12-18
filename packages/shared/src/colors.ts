/** Cursor colours: distinct hues that pass WCAG AA contrast with paired foregrounds. */
export const PARTICIPANT_COLORS = [
  '#f97316',
  '#22c55e',
  '#2563eb',
  '#e11d48',
  '#9333ea',
  '#14b8a6',
  '#eab308',
  '#db2777',
] as const;

/** Darkened text equivalents (WCAG AA >= 4.5:1 on light surfaces like `#f4f6f7` and `#ffffff`). */
const LIGHT_SURFACE_TEXT: Record<string, string> = {
  '#f97316': '#9a3412',
  '#22c55e': '#15693c',
  '#2563eb': '#1d4ed8',
  '#3b82f6': '#1d4ed8',
  '#e11d48': '#be123c',
  '#9333ea': '#6b21a8',
  '#a855f7': '#6b21a8',
  '#14b8a6': '#0f766e',
  '#eab308': '#854d0e',
  '#db2777': '#9d174d',
  '#ec4899': '#9d174d',
};

/** Picks a colour deterministically from a string such as a participant ID. */
export function colorFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return PARTICIPANT_COLORS[Math.abs(hash) % PARTICIPANT_COLORS.length]!;
}

/** Returns a WCAG-AA readable text color on light surfaces for a participant's color. */
export function participantTextColor(hex: string): string {
  return LIGHT_SURFACE_TEXT[hex.toLowerCase()] ?? '#18212b';
}

/** Returns `#18212b` or `#ffffff` — whichever gives higher WCAG contrast over `hex`. */
export function contrastOnColor(hex: string): '#18212b' | '#ffffff' {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return '#ffffff';
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const r = lin(parseInt(m[1]!, 16));
  const g = lin(parseInt(m[2]!, 16));
  const b = lin(parseInt(m[3]!, 16));
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.22 ? '#18212b' : '#ffffff';
}
