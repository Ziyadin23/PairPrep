import type { ProblemDefinition } from '../types';
import { rng } from './random';

function reference(changes: number[]): number {
  let best = changes[0]!;
  let current = 0;
  for (const c of changes) {
    current = Math.max(c, current + c);
    best = Math.max(best, current);
  }
  return best;
}

export const bestContiguousStretch: ProblemDefinition = {
  slug: 'best-contiguous-stretch',
  title: 'Best Contiguous Stretch',
  difficulty: 'easy',
  tags: ['arrays', 'dynamic-programming'],
  statement: `A food truck records its daily profit (which can be negative) in \`changes\`. The owner wants to advertise their best run: the **contiguous, non-empty** range of days with the largest total profit.

Return that largest total.`,
  functionName: 'bestContiguousStretch',
  params: [{ name: 'changes', type: 'int[]' }],
  returns: 'int',
  outputFormat: 'A single integer.',
  constraints: ['1 ≤ changes.length ≤ 10^5', '-10^4 ≤ changes[i] ≤ 10^4'],
  examples: [
    { args: [[3, -5, 4, -1, 2, -8, 1]], output: 5, explanation: 'Days 3 to 5: 4 - 1 + 2.' },
    { args: [[-7, -2, -9]], output: -2, explanation: 'The range must contain at least one day.' },
  ],
  hidden: () => {
    const r = rng(808);
    return [
      [[5]],
      [[-1]],
      [[1, 2, 3]],
      [[2, -1, 2, -1, 2]],
      [r.array(100, -50, 40)],
      [r.array(10_000, -10_000, 10_000)],
      [r.array(100_000, -10_000, 9_000)],
      [r.array(1_000, -10_000, -1)],
    ];
  },
  reference: reference as ProblemDefinition['reference'],
  hints: [
    'If the best range ending yesterday has a negative total, is it worth extending into today?',
    "Track the best total of a range ending at each day: either today alone, or yesterday's best plus today. The answer is the largest of these.",
  ],
};
