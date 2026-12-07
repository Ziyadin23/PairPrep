import type { ProblemDefinition } from '../types';
import { rng } from './random';

const MOD = 1_000_000_007;

function reference(n: number, strides: number[]): number {
  const ways = new Array<number>(n + 1).fill(0);
  ways[0] = 1;
  for (let step = 1; step <= n; step++) {
    for (const s of strides) if (s <= step) ways[step] = (ways[step]! + ways[step - s]!) % MOD;
  }
  return ways[n]!;
}

export const staircaseStrides: ProblemDefinition = {
  slug: 'staircase-strides',
  title: 'Staircase With Custom Strides',
  difficulty: 'medium',
  tags: ['dynamic-programming'],
  statement: `A game character climbs a staircase of \`n\` steps. In one move it can climb any number of steps listed in \`strides\`. The order of moves matters: climbing 1 then 2 is different from 2 then 1.

Return the number of different move sequences that land **exactly** on step \`n\`, modulo \`1000000007\`. Standing still at the bottom (\`n = 0\`) counts as one way.`,
  functionName: 'staircaseStrides',
  params: [
    { name: 'n', type: 'int' },
    { name: 'strides', type: 'int[]' },
  ],
  returns: 'int',
  outputFormat: 'A single integer (the count modulo 1000000007).',
  constraints: ['0 ≤ n ≤ 10^4', '1 ≤ strides.length ≤ 10', '1 ≤ strides[i] ≤ 100, all different'],
  examples: [
    { args: [4, [1, 2]], output: 5, explanation: '1111, 112, 121, 211, 22.' },
    { args: [7, [3, 5]], output: 0, explanation: 'No mix of 3s and 5s adds up to 7.' },
    { args: [0, [2]], output: 1 },
  ],
  hidden: () => {
    const r = rng(707);
    return [
      [1, [1]],
      [10, [1, 2]],
      [12, [2, 3, 7]],
      [50, [1, 2, 3]],
      [1000, [1, 4, 9, 16]],
      [10_000, [1, 2]],
      [9_999, r.array(1, 2, 2).concat([4, 6, 8])],
      [r.int(5000, 10_000), [1, 3, 5, 7, 11, 13]],
    ];
  },
  reference: reference as ProblemDefinition['reference'],
  hints: [
    'The number of ways to reach step k depends only on the number of ways to reach a few earlier steps.',
    'ways[k] = sum of ways[k - s] for every stride s ≤ k, with ways[0] = 1. Take the modulo as you go.',
  ],
};
