import type { ProblemDefinition } from '../types';
import { rng } from './random';

function reference(nums: number[], target: number): number[] {
  const seen = new Map<number, number>();
  for (let j = 0; j < nums.length; j++) {
    const i = seen.get(target - nums[j]!);
    if (i !== undefined) return [i, j];
    if (!seen.has(nums[j]!)) seen.set(nums[j]!, j);
  }
  return [];
}

function countPairs(nums: number[], target: number): number {
  let count = 0;
  for (let i = 0; i < nums.length; i++)
    for (let j = i + 1; j < nums.length; j++) if (nums[i]! + nums[j]! === target) count++;
  return count;
}

export const pairWithTargetSum: ProblemDefinition = {
  slug: 'pair-with-target-sum',
  title: 'Pair With Target Sum',
  difficulty: 'easy',
  tags: ['arrays', 'hashing'],
  statement: `A shop lists item prices in \`prices\`. A customer has a gift card worth exactly \`target\` and wants to buy **two different items** that use up the whole card.

Return the positions \`[i, j]\` of those two items, with \`i < j\`. Each input has exactly one such pair.`,
  functionName: 'pairWithTargetSum',
  params: [
    { name: 'prices', type: 'int[]' },
    { name: 'target', type: 'int' },
  ],
  returns: 'int[]',
  outputFormat: 'A JSON array of two indices, smallest first.',
  constraints: [
    '2 ≤ prices.length ≤ 5000',
    '-10^6 ≤ prices[i], target ≤ 10^6 (prices can be negative after discounts)',
    'Exactly one pair adds up to target.',
  ],
  examples: [
    { args: [[4, 9, 2, 7], 11], output: [1, 2], explanation: '9 + 2 = 11.' },
    { args: [[5, 5, 1], 10], output: [0, 1], explanation: 'Two items can have the same price.' },
    {
      args: [[-3, 8, 14, 6], 3],
      output: [0, 3],
      explanation: 'A discount can make a price negative.',
    },
  ],
  hidden: () => {
    const r = rng(101);
    const cases: unknown[][] = [
      [[1, 2], 3],
      [[0, -4, 4], 0],
    ];
    // Small arrays: random values, retried until exactly one pair matches.
    for (const size of [8, 30, 120]) {
      for (;;) {
        const nums = r.array(size, -500, 500);
        const i = r.int(0, size - 2);
        const j = r.int(i + 1, size - 1);
        const target = nums[i]! + nums[j]!;
        if (countPairs(nums, target) === 1) {
          cases.push([nums, target]);
          break;
        }
      }
    }
    // Large arrays: other values stay in [-10^5, 10^5], so no other pair can reach the target.
    for (const size of [2000, 5000]) {
      const nums = r.array(size, -100_000, 100_000);
      const i = r.int(0, size - 2);
      const j = r.int(i + 1, size - 1);
      nums[i] = 600_000 + r.int(0, 1000);
      nums[j] = 300_000 + r.int(0, 1000);
      cases.push([nums, nums[i]! + nums[j]!]);
    }
    return cases;
  },
  reference: reference as ProblemDefinition['reference'],
  hints: [
    'For each price, which other price would complete the card? Can you look that up quickly?',
    'Walk the list once, remembering the prices you have seen in a hash map from price to index.',
  ],
};
