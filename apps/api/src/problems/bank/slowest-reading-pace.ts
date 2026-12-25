import type { ProblemDefinition } from '../types';
import { rng } from './random';

function reference(chapters: number[], nights: number): number {
  const nightsAt = (pace: number) => chapters.reduce((sum, c) => sum + Math.ceil(c / pace), 0);
  let low = 1;
  let high = Math.max(...chapters);
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (nightsAt(mid) <= nights) high = mid;
    else low = mid + 1;
  }
  return low;
}

export const slowestReadingPace: ProblemDefinition = {
  slug: 'slowest-reading-pace',
  title: 'Slowest Reading Pace',
  difficulty: 'medium',
  tags: ['arrays', 'binary-search'],
  statement: `A book club has \`nights\` evenings to finish a book. \`chapters[i]\` is the number of pages in chapter \`i\`. Each evening they pick **one** chapter and read up to \`pace\` pages of it. If fewer than \`pace\` pages are left in that chapter, they read those and stop for the evening.

Return the smallest whole number \`pace\` that lets them finish every chapter in time.`,
  functionName: 'slowestReadingPace',
  params: [
    { name: 'chapters', type: 'int[]' },
    { name: 'nights', type: 'int' },
  ],
  returns: 'int',
  outputFormat: 'A single integer.',
  constraints: [
    '1 ≤ chapters.length ≤ nights ≤ 10^9',
    'chapters.length ≤ 2000',
    '1 ≤ chapters[i] ≤ 10^6',
  ],
  examples: [
    {
      args: [[4, 9, 3, 8], 6],
      output: 5,
      explanation:
        'At 5 pages the chapters take 1 + 2 + 1 + 2 = 6 evenings. At 4 pages they take 7.',
    },
    {
      args: [[12, 5], 2],
      output: 12,
      explanation: 'Each chapter must be finished in one evening.',
    },
  ],
  hidden: () => {
    const r = rng(1414);
    return [
      [[1], 1],
      [[10], 3],
      [[7, 7, 7], 21],
      [[1_000_000], 1_000_000_000],
      [r.array(50, 1, 100), 80],
      [r.array(2_000, 1, 1_000_000), 5_000],
      [r.array(2_000, 900_000, 1_000_000), 123_456],
      // One evening per chapter: too slow for trying every pace in turn.
      [r.array(2_000, 900_000, 1_000_000), 2_000],
      // The most evenings any pace can need, 2 * 10^9, still fits in 32 bits.
      [Array.from({ length: 2_000 }, () => 1_000_000), 1_000_000_000],
    ];
  },
  reference: reference as ProblemDefinition['reference'],
  hints: [
    'If a pace is fast enough, every faster pace is too. What does that let you do with the range of possible paces?',
    'A chapter of `c` pages takes `c / pace` evenings, rounded up. Binary search between 1 and the longest chapter for the first pace whose total fits.',
  ],
};
