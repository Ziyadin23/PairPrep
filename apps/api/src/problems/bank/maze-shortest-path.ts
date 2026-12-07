import type { ProblemDefinition } from '../types';
import { rng } from './random';

function reference(maze: string[]): number {
  const rows = maze.length;
  const cols = maze[0]!.length;
  if (maze[0]![0] === '#' || maze[rows - 1]![cols - 1] === '#') return -1;
  const dist = maze.map((row) => Array.from(row, () => -1));
  dist[0]![0] = 0;
  const queue: [number, number][] = [[0, 0]];
  for (let head = 0; head < queue.length; head++) {
    const [y, x] = queue[head]!;
    if (y === rows - 1 && x === cols - 1) return dist[y]![x]!;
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
        maze[ny]![nx] === '.' &&
        dist[ny]![nx] === -1
      ) {
        dist[ny]![nx] = dist[y]![x]! + 1;
        queue.push([ny, nx]);
      }
    }
  }
  return -1;
}

export const mazeShortestPath: ProblemDefinition = {
  slug: 'maze-shortest-path',
  title: 'Shortest Way Through the Warehouse',
  difficulty: 'medium',
  tags: ['graphs', 'bfs', 'matrix'],
  statement: `A delivery robot starts at the top-left cell of a warehouse floor plan and must reach the bottom-right cell. \`.\` is an open cell and \`#\` is a shelf. Each move goes one cell up, down, left or right.

Return the fewest moves needed, or \`-1\` if the robot cannot get there (including when the start or the goal is a shelf).`,
  functionName: 'shortestPath',
  params: [{ name: 'maze', type: 'string[]' }],
  returns: 'int',
  outputFormat: 'A single integer.',
  constraints: ['1 ≤ rows, columns ≤ 300', 'All rows have the same length.'],
  examples: [
    { args: [['..#', '#..', '#..']], output: 4 },
    { args: [['.#', '#.']], output: -1 },
    { args: [['.']], output: 0, explanation: 'The robot is already at the goal.' },
  ],
  hidden: () => {
    const r = rng(1111);
    const floor = (h: number, w: number, shelfChance: number) => {
      const rows = Array.from({ length: h }, () =>
        Array.from({ length: w }, () => (r.next() < shelfChance ? '#' : '.')),
      );
      rows[0]![0] = '.';
      rows[h - 1]![w - 1] = '.';
      return rows.map((row) => row.join(''));
    };
    return [
      [['#']],
      [['..', '..']],
      [['.#.', '.#.', '...']],
      [['....', '###.', '....', '.###', '....']],
      [floor(20, 20, 0.25)],
      [floor(100, 150, 0.3)],
      [floor(300, 300, 0.2)],
      [floor(300, 300, 0.45)],
    ];
  },
  reference: reference as ProblemDefinition['reference'],
  hints: [
    'All moves cost the same, so explore the floor in rings of increasing distance from the start.',
    'Breadth-first search from the top-left; the first time you reach the goal, its distance is the answer.',
  ],
};
