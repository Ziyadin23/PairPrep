import type { ProblemDefinition } from '../types';
import { rng } from './random';

function reference(slots: number[][]): number[][] {
  const sorted = [...slots].sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!);
  const merged: number[][] = [];
  for (const [start, end] of sorted) {
    const last = merged[merged.length - 1];
    if (last && start! <= last[1]!) last[1] = Math.max(last[1]!, end!);
    else merged.push([start!, end!]);
  }
  return merged;
}

export const mergeBookingSlots: ProblemDefinition = {
  slug: 'merge-booking-slots',
  title: 'Merge Booking Slots',
  difficulty: 'medium',
  tags: ['arrays', 'sorting', 'intervals'],
  statement: `A meeting room's bookings arrive as \`[start, end]\` pairs (minutes after opening), in no particular order. Bookings that overlap, or that touch (one ends exactly when the next starts), should be shown as one block on the calendar.

Return the combined blocks sorted by start time.`,
  functionName: 'mergeBookingSlots',
  params: [{ name: 'slots', type: 'int[][]' }],
  returns: 'int[][]',
  outputFormat: 'A JSON array of `[start, end]` pairs, sorted by start.',
  constraints: ['1 ≤ slots.length ≤ 5 · 10^3', '0 ≤ start < end ≤ 10^6'],
  examples: [
    {
      args: [
        [
          [60, 90],
          [0, 30],
          [80, 120],
        ],
      ],
      output: [
        [0, 30],
        [60, 120],
      ],
    },
    {
      args: [
        [
          [10, 20],
          [20, 25],
        ],
      ],
      output: [[10, 25]],
      explanation: 'The first booking ends exactly when the second starts.',
    },
  ],
  hidden: () => {
    const r = rng(303);
    const cases: unknown[][] = [
      [[[5, 6]]],
      [
        [
          [1, 10],
          [2, 3],
          [4, 5],
        ],
      ],
      [
        [
          [3, 4],
          [1, 2],
        ],
      ],
    ];
    for (const n of [10, 100, 1000, 4_000]) {
      const span = n * 20;
      const slots = Array.from({ length: n }, () => {
        const start = r.int(0, span);
        return [start, start + r.int(1, 40)];
      });
      cases.push([slots]);
    }
    return cases;
  },
  reference: reference as ProblemDefinition['reference'],
  hints: [
    'If the bookings were sorted by start time, which ones could merge with each other?',
    'Sort by start, then keep extending the last block while the next booking starts before (or exactly when) it ends.',
  ],
};
