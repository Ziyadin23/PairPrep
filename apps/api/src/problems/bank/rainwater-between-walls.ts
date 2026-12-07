import type { ProblemDefinition } from '../types';
import { rng } from './random';

function reference(heights: number[]): number {
  let left = 0;
  let right = heights.length - 1;
  let leftMax = 0;
  let rightMax = 0;
  let water = 0;
  while (left < right) {
    if (heights[left]! < heights[right]!) {
      leftMax = Math.max(leftMax, heights[left]!);
      water += leftMax - heights[left]!;
      left++;
    } else {
      rightMax = Math.max(rightMax, heights[right]!);
      water += rightMax - heights[right]!;
      right--;
    }
  }
  return water;
}

export const rainwaterBetweenWalls: ProblemDefinition = {
  slug: 'rainwater-between-walls',
  title: 'Rainwater Between Walls',
  difficulty: 'hard',
  tags: ['arrays', 'two-pointers'],
  statement: `A garden is a row of stone columns of width 1; \`heights[i]\` is the height of column \`i\`. After heavy rain, water collects in the dips between taller columns. Water at a column rises to the lower of the tallest column on its left and the tallest on its right.

Return the total units of water held.`,
  functionName: 'rainwater',
  params: [{ name: 'heights', type: 'int[]' }],
  returns: 'int',
  outputFormat: 'A single integer.',
  constraints: ['1 ≤ heights.length ≤ 10^5', '0 ≤ heights[i] ≤ 10^4'],
  examples: [
    {
      args: [[3, 0, 2, 0, 4]],
      output: 7,
      explanation: '3 + 1 + 3 units above the three low columns.',
    },
    { args: [[1, 2, 3]], output: 0, explanation: 'Water runs off to the left.' },
  ],
  hidden: () => {
    const r = rng(1212);
    return [
      [[0]],
      [[5, 5]],
      [[2, 0, 2]],
      [[4, 2, 0, 3, 2, 5]],
      [r.array(50, 0, 10)],
      [r.array(10_000, 0, 10_000)],
      [r.array(100_000, 0, 10_000)],
      [Array.from({ length: 1000 }, (_, i) => Math.abs(500 - i))],
    ];
  },
  reference: reference as ProblemDefinition['reference'],
  hints: [
    'For each column, the water above it is min(tallest to the left, tallest to the right) minus its height.',
    'Two pointers from both ends: always move the side with the lower wall, because that wall decides the water level there.',
  ],
};
