import { describe, expect, it } from 'vitest';
import { diffOutput, isWhitespaceOnlyDiff, visualizeWhitespace } from './diff';

describe('diffOutput', () => {
  it('returns one equal part for identical outputs', () => {
    expect(diffOutput('[1,2]', '[1,2]')).toEqual([{ kind: 'equal', text: '[1,2]' }]);
    expect(diffOutput('', '')).toEqual([]);
  });

  it('highlights inline additions and deletions cleanly', () => {
    expect(diffOutput('[0,1]', '[1,0]')).toEqual([
      { kind: 'equal', text: '[' },
      { kind: 'del', text: '0,' },
      { kind: 'equal', text: '1' },
      { kind: 'add', text: ',0' },
      { kind: 'equal', text: ']' },
    ]);
  });

  it('detects whitespace-only differences and renders visible glyphs', () => {
    expect(isWhitespaceOnlyDiff('[1,2]', '[1, 2]\n')).toBe(true);
    expect(isWhitespaceOnlyDiff('[1,2]', '[1,3]')).toBe(false);
    expect(visualizeWhitespace('a b\n')).toBe('a·b↵\n');
  });

  it('handles very long outputs without quadratic blowup', () => {
    const a = `${'a'.repeat(1000)}X${'b'.repeat(1000)}`;
    const b = `${'a'.repeat(1000)}Y${'b'.repeat(1000)}`;
    expect(diffOutput(a, b)).toEqual([
      { kind: 'equal', text: 'a'.repeat(1000) },
      { kind: 'del', text: 'X' },
      { kind: 'add', text: 'Y' },
      { kind: 'equal', text: 'b'.repeat(1000) },
    ]);
  });
});
