import type { ProblemDefinition } from '../types';
import { rng } from './random';

function reference(amounts: number[], goal: number): number {
  const seen = new Map([[0, 1]]);
  let total = 0;
  let count = 0;
  for (const amount of amounts) {
    total += amount;
    count += seen.get(total - goal) ?? 0;
    seen.set(total, (seen.get(total) ?? 0) + 1);
  }
  return count;
}

export const stretchesWithTotal: ProblemDefinition = {
  slug: 'stretches-with-total',
  title: 'Stretches With Total',
  difficulty: 'medium',
  tags: ['arrays', 'prefix-sum', 'hashing'],
  statement: `A bookkeeper is looking for a mistake of exactly \`goal\` coins. \`amounts\` lists the day's entries in order: income is positive, spending is negative, and an entry can be 0.

Return how many **contiguous, non-empty** stretches of entries add up to exactly \`goal\`. Stretches may overlap.`,
  functionName: 'stretchesWithTotal',
  params: [
    { name: 'amounts', type: 'int[]' },
    { name: 'goal', type: 'int' },
  ],
  returns: 'int',
  outputFormat: 'A single integer.',
  constraints: [
    '1 ≤ amounts.length ≤ 3 · 10^4',
    '-10^3 ≤ amounts[i] ≤ 10^3',
    '-10^7 ≤ goal ≤ 10^7',
  ],
  examples: [
    {
      args: [[2, -1, 3, -2, 1], 2],
      output: 4,
      explanation: 'The stretches are [2], [2, -1, 3, -2], [-1, 3] and [3, -2, 1].',
    },
    { args: [[0, 0, 0], 0], output: 6, explanation: 'Every stretch adds up to 0.' },
  ],
  hidden: () => {
    const r = rng(1616);
    return [
      [[5], 5],
      [[5], 0],
      [[1, 2, 3], 7],
      [[-1, -1, 1], 0],
      [r.array(200, -5, 5), 3],
      [r.array(5_000, -1_000, 1_000), -250],
      [r.array(20_000, -9, 9), 100],
      [Array.from({ length: 30_000 }, () => 0), 0],
    ];
  },
  reference: reference as ProblemDefinition['reference'],
  hints: [
    'If you know the running total before and after a stretch, how do you get the total of the stretch itself?',
    'At each entry, a stretch ending here works if some earlier running total equals the current one minus `goal`. Keep a count of the running totals seen so far, starting with one 0.',
  ],
};
