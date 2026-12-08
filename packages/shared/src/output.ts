/**
 * Normalises program output for comparison against expected output: trailing
 * whitespace on each line and trailing blank lines are ignored, and line
 * endings are unified.
 */
export function normalizeOutput(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trimEnd();
}

/**
 * Compares actual and expected output. When both sides parse as JSON they are
 * compared structurally, so `[1, 2]` matches `[1,2]`.
 */
export function outputsMatch(actual: string, expected: string): boolean {
  const a = normalizeOutput(actual);
  const e = normalizeOutput(expected);
  if (a === e) return true;
  const pa = tryParseJson(a);
  const pe = tryParseJson(e);
  if (pa.ok && pe.ok) return JSON.stringify(pa.value) === JSON.stringify(pe.value);
  return false;
}

function tryParseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

const encoder = new TextEncoder();

/**
 * Length of a string in UTF-8 bytes, the unit the server's size limits use.
 * Works in browsers too (unlike `Buffer.byteLength`).
 */
export function utf8Length(text: string): number {
  return encoder.encode(text).length;
}

/** Truncates a string so that its UTF-8 encoding fits in `maxBytes`. */
export function truncateUtf8(text: string, maxBytes: number): { text: string; truncated: boolean } {
  const bytes = utf8Length(text);
  if (bytes <= maxBytes) return { text, truncated: false };
  const encoded = encoder.encode(text).slice(0, maxBytes);
  // `fatal: false` drops a trailing partial character instead of throwing.
  return {
    text: new TextDecoder('utf-8', { fatal: false }).decode(encoded).replace(/�$/, ''),
    truncated: true,
  };
}
