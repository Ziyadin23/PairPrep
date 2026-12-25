import type { ProblemDefinition } from '../types';
import { rng } from './random';

/** Sorted lengths and joined lengths are both non-decreasing, so two queues replace a heap. */
function reference(ropes: number[]): number {
  const singles = [...ropes].sort((a, b) => a - b);
  const joined: number[] = [];
  let s = 0;
  let j = 0;
  const shortest = () =>
    j >= joined.length || (s < singles.length && singles[s]! <= joined[j]!)
      ? singles[s++]!
      : joined[j++]!;
  let effort = 0;
  for (let joins = 1; joins < ropes.length; joins++) {
    const length = shortest() + shortest();
    effort += length;
    joined.push(length);
  }
  return effort;
}

export const joinTheRopes: ProblemDefinition = {
  slug: 'join-the-ropes',
  title: 'Join the Ropes',
  difficulty: 'medium',
  tags: ['arrays', 'heap', 'greedy'],
  statement: `A climbing club wants to tie all its spare ropes into one. Tying two ropes together makes a single rope as long as both, and testing the new knot takes effort equal to that **combined length**.

Given the lengths in \`ropes\`, return the least total effort needed to end up with one rope.`,
  functionName: 'joinTheRopes',
  params: [{ name: 'ropes', type: 'int[]' }],
  returns: 'int',
  outputFormat: 'A single integer. `0` if there is only one rope.',
  constraints: ['1 ≤ ropes.length ≤ 10^4', '1 ≤ ropes[i] ≤ 10^3'],
  examples: [
    {
      args: [[4, 3, 2, 6]],
      output: 29,
      explanation: 'Join 2 and 3 (5), then 4 and 5 (9), then 6 and 9 (15): 5 + 9 + 15.',
    },
    { args: [[7]], output: 0, explanation: 'There is nothing to join.' },
  ],
  hidden: () => {
    const r = rng(1515);
    return [
      [[1, 1]],
      [[5, 5, 5, 5]],
      [[1, 2, 3, 4, 5, 6]],
      [[1000, 1, 1, 1]],
      [r.array(100, 1, 50)],
      [r.array(2_000, 1, 1_000)],
      [r.array(10_000, 1, 1_000)],
      [Array.from({ length: 10_000 }, () => 1_000)],
    ];
  },
  reference: reference as ProblemDefinition['reference'],
  hints: [
    'A rope joined early is tested again as part of every later knot. Which ropes should go first?',
    'Always join the two shortest ropes you have. A min-heap gives you both, and takes the new rope back, in logarithmic time.',
  ],
};
