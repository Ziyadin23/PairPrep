import { describe, expect, it } from 'vitest';
import { normalizeOutput, outputsMatch, truncateUtf8, utf8Length } from './output';

describe('output comparison', () => {
  it('ignores trailing whitespace and line endings', () => {
    expect(normalizeOutput('1 2  \r\n3\n\n')).toBe('1 2\n3');
    expect(outputsMatch('hello\n', 'hello')).toBe(true);
  });

  it('compares JSON structurally', () => {
    expect(outputsMatch('[1, 2, 3]', '[1,2,3]')).toBe(true);
    expect(outputsMatch('{"a": 1}', '{"a":1}')).toBe(true);
    expect(outputsMatch('[1,2]', '[2,1]')).toBe(false);
  });

  it('does not treat different text as equal', () => {
    expect(outputsMatch('true', 'false')).toBe(false);
    expect(outputsMatch('abc', 'abd')).toBe(false);
  });
});

describe('truncateUtf8', () => {
  it('leaves short strings alone', () => {
    expect(truncateUtf8('abc', 10)).toEqual({ text: 'abc', truncated: false });
  });

  it('cuts to the byte limit without splitting characters', () => {
    const { text, truncated } = truncateUtf8('aé€😀', 5);
    expect(truncated).toBe(true);
    expect(text).toBe('aé');
    expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(5);
  });
});

describe('utf8Length', () => {
  it('counts bytes, not characters', () => {
    expect(utf8Length('abc')).toBe(3);
    expect(utf8Length('é')).toBe(2);
    expect(utf8Length('€')).toBe(3);
    expect(utf8Length('😀')).toBe(4);
    expect(utf8Length('é'.repeat(10_000))).toBe(20_000);
  });
});
