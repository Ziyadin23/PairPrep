import type { ProblemDefinition } from '../types';
import { rng } from './random';

function reference(grid: number[][]): number[][] {
  const n = grid.length;
  return Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => grid[n - 1 - c]![r]!),
  );
}

export const turnTheGrid: ProblemDefinition = {
  slug: 'turn-the-grid',
  title: 'Turn the Grid',
  difficulty: 'easy',
  tags: ['arrays', 'matrix'],
  statement: `A photo editor stores a square image as an \`n × n\` grid of pixel values. Implement the "rotate right" button: return the grid turned **90 degrees clockwise**.

As a follow-up, think about how you would do it in place, without a second grid.`,
  functionName: 'turnTheGrid',
  params: [{ name: 'grid', type: 'int[][]' }],
  returns: 'int[][]',
  outputFormat: 'The rotated grid as a JSON array of rows.',
  constraints: ['1 ≤ n ≤ 200', '0 ≤ grid[r][c] ≤ 255'],
  examples: [
    {
      args: [
        [
          [1, 2],
          [3, 4],
        ],
      ],
      output: [
        [3, 1],
        [4, 2],
      ],
    },
    {
      args: [
        [
          [1, 2, 3],
          [4, 5, 6],
          [7, 8, 9],
        ],
      ],
      output: [
        [7, 4, 1],
        [8, 5, 2],
        [9, 6, 3],
      ],
    },
  ],
  hidden: () => {
    const r = rng(606);
    const square = (n: number) => Array.from({ length: n }, () => r.array(n, 0, 255));
    return [[[[42]]], [square(4)], [square(5)], [square(17)], [square(100)], [square(200)]];
  },
  reference: reference as ProblemDefinition['reference'],
  hints: [
    'Where does the top row end up after a clockwise turn? Where does the left column end up?',
    'Turning clockwise is the same as transposing (swap rows and columns) and then reversing each row.',
  ],
};
