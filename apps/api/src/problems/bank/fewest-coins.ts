import type { ProblemDefinition } from '../types';
import { rng } from './random';

function reference(coins: number[], amount: number): number {
  const best = new Array<number>(amount + 1).fill(Infinity);
  best[0] = 0;
  for (let a = 1; a <= amount; a++) {
    for (const c of coins) if (c <= a && best[a - c]! + 1 < best[a]!) best[a] = best[a - c]! + 1;
  }
  return best[amount] === Infinity ? -1 : best[amount]!;
}

export const fewestCoins: ProblemDefinition = {
  slug: 'fewest-coins',
  title: 'Fewest Coins',
  difficulty: 'medium',
  tags: ['dynamic-programming'],
  statement: `A vending machine must return exactly \`amount\` cents in change, using coins whose values are listed in \`coins\`. It has an unlimited supply of each coin.

Return the smallest number of coins that adds up to \`amount\`, or \`-1\` if it cannot be done. Returning \`0\` cents takes \`0\` coins.`,
  functionName: 'fewestCoins',
  params: [
    { name: 'coins', type: 'int[]' },
    { name: 'amount', type: 'int' },
  ],
  returns: 'int',
  outputFormat: 'A single integer.',
  constraints: ['1 ≤ coins.length ≤ 12', '1 ≤ coins[i] ≤ 10^4', '0 ≤ amount ≤ 10^4'],
  examples: [
    {
      args: [[1, 5, 12], 16],
      output: 4,
      explanation: '5 + 5 + 5 + 1. Taking the 12 first would need 5 coins.',
    },
    { args: [[4, 6], 9], output: -1 },
    { args: [[7], 0], output: 0 },
  ],
  hidden: () => {
    const r = rng(1010);
    return [
      [[1], 1],
      [[2], 3],
      [[1, 3, 4], 6],
      [[186, 419, 83, 408], 6249],
      [[3, 7, 405, 436], 8839],
      [r.array(5, 1, 50), 9_999],
      [[25, 10, 5], 10_000],
      [[9, 14], 10_000],
    ];
  },
  reference: reference as ProblemDefinition['reference'],
  hints: [
    'Always taking the biggest coin that fits does not always work (see the first example).',
    'Let best[a] be the fewest coins for amount a. Then best[a] = 1 + min(best[a - c]) over coins c ≤ a.',
  ],
};
