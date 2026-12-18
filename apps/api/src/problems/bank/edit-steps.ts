import type { ProblemDefinition } from '../types';
import { rng } from './random';

function reference(source: string, target: string): number {
  let prev = Array.from({ length: target.length + 1 }, (_, j) => j);
  for (let i = 1; i <= source.length; i++) {
    const cur = [i];
    for (let j = 1; j <= target.length; j++) {
      const replace = prev[j - 1]! + (source[i - 1] === target[j - 1] ? 0 : 1);
      cur[j] = Math.min(replace, prev[j]! + 1, cur[j - 1]! + 1);
    }
    prev = cur;
  }
  return prev[target.length]!;
}

export const editSteps: ProblemDefinition = {
  slug: 'edit-steps',
  title: 'Edit Steps Between Words',
  difficulty: 'hard',
  tags: ['strings', 'dynamic-programming'],
  statement: `A spell checker ranks suggestions by how many single-character edits turn the typed word \`source\` into a dictionary word \`target\`. One edit is inserting a character, deleting a character, or replacing one character with another.

Return the fewest edits needed.`,
  functionName: 'editSteps',
  params: [
    { name: 'source', type: 'string' },
    { name: 'target', type: 'string' },
  ],
  returns: 'int',
  outputFormat: 'A single integer.',
  constraints: ['0 ≤ source.length, target.length ≤ 2000', 'Lowercase English letters only.'],
  examples: [
    { args: ['kitten', 'sitting'], output: 3, explanation: 'k→s, e→i, then insert g.' },
    { args: ['flaw', 'lawn'], output: 2, explanation: 'Delete f, insert n.' },
    { args: ['', 'abc'], output: 3 },
  ],
  hidden: () => {
    const r = rng(1313);
    const word = (n: number) => Array.from({ length: n }, () => 'abcde'[r.int(0, 4)]).join('');
    const base = word(1500);
    const mutated = base
      .split('')
      .filter(() => r.next() > 0.05)
      .map((c) => (r.next() < 0.05 ? 'z' : c))
      .join('');
    return [
      ['', ''],
      ['same', 'same'],
      ['abc', ''],
      ['intention', 'execution'],
      [word(30), word(25)],
      [word(300), word(320)],
      [base, mutated],
      [word(1500), word(1500)],
    ];
  },
  reference: reference as ProblemDefinition['reference'],
  hints: [
    'Compare the last characters. If they match, no edit is needed for them; if not, one of the three edits handles them.',
    'Let d[i][j] be the answer for the first i letters of `source` and the first j of `target`. Each cell depends on its left, upper and upper-left neighbours.',
  ],
};
