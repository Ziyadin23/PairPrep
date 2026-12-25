import type { ProblemDefinition } from '../types';
import { rng } from './random';

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function reference(grid: string[], word: string): boolean {
  const used = grid.map((row) => Array.from(row, () => false));
  const trace = (r: number, c: number, i: number): boolean => {
    if (grid[r]?.[c] !== word[i] || used[r]![c]) return false;
    if (i === word.length - 1) return true;
    used[r]![c] = true;
    const found = STEPS.some(([dr, dc]) => trace(r + dr, c + dc, i + 1));
    used[r]![c] = false;
    return found;
  };
  return grid.some((row, r) => Array.from(row).some((_, c) => trace(r, c, 0)));
}

export const traceTheWord: ProblemDefinition = {
  slug: 'trace-the-word',
  title: 'Trace the Word',
  difficulty: 'medium',
  tags: ['matrix', 'backtracking', 'dfs'],
  statement: `A puzzle page prints a \`grid\` of letters, where each string is one row. You solve it by putting a finger on any letter and sliding it **up, down, left or right**, one letter at a time, to spell \`word\`. The finger may not touch the same square twice.

Return whether the word can be traced.`,
  functionName: 'traceTheWord',
  params: [
    { name: 'grid', type: 'string[]' },
    { name: 'word', type: 'string' },
  ],
  returns: 'bool',
  outputFormat: '`true` or `false`.',
  constraints: [
    '1 ≤ rows, columns ≤ 6; all rows have the same length',
    '1 ≤ word.length ≤ 12',
    'The grid and the word contain only lowercase letters.',
  ],
  examples: [
    {
      args: [['stop', 'aler', 'tine'], 'salt'],
      output: true,
      explanation: 'Start at the top-left `s`, go down to `a`, right to `l`, then up to `t`.',
    },
    {
      args: [['stop', 'aler', 'tine'], 'tot'],
      output: false,
      explanation: 'The only `t` next to the `o` would have to be used twice.',
    },
  ],
  hidden: () => {
    const r = rng(1717);
    const letters = (size: number, alphabet: string) =>
      Array.from({ length: size }, () =>
        Array.from({ length: size }, () => r.pick(alphabet.split(''))).join(''),
      );
    /** Reads a word off the grid along a random path, so the answer is true. */
    const walk = (grid: string[], length: number) => {
      let [row, col] = [r.int(0, grid.length - 1), r.int(0, grid.length - 1)];
      const visited = new Set<string>();
      let word = '';
      while (word.length < length) {
        visited.add(`${row},${col}`);
        word += grid[row]![col]!;
        const next = STEPS.map(([dr, dc]) => [row + dr, col + dc] as const).filter(
          ([y, x]) => grid[y]?.[x] !== undefined && !visited.has(`${y},${x}`),
        );
        if (next.length === 0) break;
        [row, col] = r.pick(next) as [number, number];
      }
      return word;
    };
    const small = letters(4, 'abcde');
    const large = letters(6, 'abcd');
    return [
      [['a'], 'a'],
      [['a'], 'aa'],
      [['ab', 'cd'], 'abdc'],
      [['ab', 'cd'], 'ad'],
      // A dead end has to give its squares back, whichever direction is tried first.
      [['baab', 'baba'], 'aababb'],
      [['abc', 'hid', 'gfe'], 'abcdefghi'],
      [['aaaa', 'aaaa', 'aaaa', 'aaaa'], 'aaaaaaaab'],
      [small, walk(small, 7)],
      [large, walk(large, 12)],
      [large, 'abcdabcdabcd'],
    ];
  },
  reference: reference as ProblemDefinition['reference'],
  hints: [
    'From a square that matches the current letter, which squares could hold the next one? Try each in turn.',
    'Mark a square as used before you move on from it, and clear the mark when that path fails, so other paths can still use it.',
  ],
};
