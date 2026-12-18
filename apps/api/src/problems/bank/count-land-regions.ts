import type { ProblemDefinition } from '../types';
import { rng } from './random';

function reference(grid: string[]): number {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const seen = grid.map((row) => Array.from(row, () => false));
  let regions = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r]![c] !== '#' || seen[r]![c]) continue;
      regions++;
      const queue: [number, number][] = [[r, c]];
      seen[r]![c] = true;
      while (queue.length) {
        const [y, x] = queue.pop()!;
        for (const [dy, dx] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const ny = y + dy;
          const nx = x + dx;
          if (
            ny >= 0 &&
            ny < rows &&
            nx >= 0 &&
            nx < cols &&
            grid[ny]![nx] === '#' &&
            !seen[ny]![nx]
          ) {
            seen[ny]![nx] = true;
            queue.push([ny, nx]);
          }
        }
      }
    }
  }
  return regions;
}

export const countLandRegions: ProblemDefinition = {
  slug: 'count-land-regions',
  title: 'Count Land Regions',
  difficulty: 'medium',
  tags: ['graphs', 'matrix', 'dfs', 'bfs'],
  statement: `A satellite image is a grid of strings: \`#\` is land and \`.\` is water. Land cells that touch **up, down, left or right** belong to the same region (diagonals don't count).

Return the number of separate land regions.`,
  functionName: 'countLandRegions',
  params: [{ name: 'grid', type: 'string[]' }],
  returns: 'int',
  outputFormat: 'A single integer.',
  constraints: ['1 ≤ rows, columns ≤ 200', 'All rows have the same length.'],
  examples: [
    { args: [['##..', '#...', '..##', '...#']], output: 2 },
    {
      args: [['#.#', '.#.', '#.#']],
      output: 5,
      explanation: 'Diagonal neighbours are separate regions.',
    },
  ],
  hidden: () => {
    const r = rng(505);
    const grid = (h: number, w: number, landChance: number) =>
      Array.from({ length: h }, () =>
        Array.from({ length: w }, () => (r.next() < landChance ? '#' : '.')).join(''),
      );
    return [
      [['.']],
      [['#']],
      [['####', '#..#', '####']],
      [grid(5, 7, 0.4)],
      [grid(30, 30, 0.45)],
      [grid(200, 200, 0.5)],
      [grid(200, 200, 0.2)],
    ];
  },
  reference: reference as ProblemDefinition['reference'],
  hints: [
    'Each time you find a land cell you have not visited, you have found a new region.',
    'From that cell, flood-fill (DFS or BFS) every connected land cell and mark it visited.',
  ],
};
