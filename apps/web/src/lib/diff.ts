export interface DiffPart {
  kind: 'equal' | 'add' | 'del';
  text: string;
}

/**
 * Computes a compact inline diff between `expected` and `actual`.
 * Uses Myers/LCS DP for outputs up to 400 characters and falls back to a
 * common-prefix/common-suffix diff for longer outputs to stay instant.
 */
export function diffOutput(expected: string, actual: string): DiffPart[] {
  if (expected === actual) return expected ? [{ kind: 'equal', text: expected }] : [];

  let prefix = 0;
  const maxPrefix = Math.min(expected.length, actual.length);
  while (prefix < maxPrefix && expected[prefix] === actual[prefix]) prefix++;

  let suffix = 0;
  const maxSuffix = Math.min(expected.length - prefix, actual.length - prefix);
  while (
    suffix < maxSuffix &&
    expected[expected.length - 1 - suffix] === actual[actual.length - 1 - suffix]
  ) {
    suffix++;
  }

  const midExp = expected.slice(prefix, expected.length - suffix);
  const midAct = actual.slice(prefix, actual.length - suffix);

  const parts: DiffPart[] = [];
  if (prefix > 0) parts.push({ kind: 'equal', text: expected.slice(0, prefix) });

  if (midExp.length * midAct.length <= 160_000 && midExp.length > 0 && midAct.length > 0) {
    parts.push(...lcsDiff(midExp, midAct));
  } else {
    if (midExp) parts.push({ kind: 'del', text: midExp });
    if (midAct) parts.push({ kind: 'add', text: midAct });
  }

  if (suffix > 0) parts.push({ kind: 'equal', text: expected.slice(expected.length - suffix) });
  return mergeParts(parts);
}

function lcsDiff(a: string, b: string): DiffPart[] {
  const m = a.length;
  const n = b.length;
  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }
  const out: DiffPart[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ kind: 'equal', text: a[i]! });
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      out.push({ kind: 'del', text: a[i]! });
      i++;
    } else {
      out.push({ kind: 'add', text: b[j]! });
      j++;
    }
  }
  while (i < m) out.push({ kind: 'del', text: a[i++]! });
  while (j < n) out.push({ kind: 'add', text: b[j++]! });
  return out;
}

function mergeParts(parts: DiffPart[]): DiffPart[] {
  const merged: DiffPart[] = [];
  for (const part of parts) {
    if (!part.text) continue;
    const prev = merged.at(-1);
    if (prev && prev.kind === part.kind) prev.text += part.text;
    else merged.push({ ...part });
  }
  return merged;
}

/** True when two outputs differ only in whitespace (spaces, tabs, or newlines). */
export function isWhitespaceOnlyDiff(expected: string, actual: string): boolean {
  return expected !== actual && expected.replace(/\s+/g, '') === actual.replace(/\s+/g, '');
}

/** Replaces spaces, tabs, and newlines with visible glyphs so whitespace mismatches stand out. */
export function visualizeWhitespace(text: string): string {
  return text.replace(/ /g, '·').replace(/\t/g, '→').replace(/\r/g, '␍').replace(/\n/g, '↵\n');
}
