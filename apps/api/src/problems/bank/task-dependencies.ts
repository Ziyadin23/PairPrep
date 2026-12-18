import type { ProblemDefinition } from '../types';
import { rng } from './random';

function reference(n: number, dependencies: number[][]): boolean {
  const indegree = new Array<number>(n).fill(0);
  const next: number[][] = Array.from({ length: n }, () => []);
  for (const [task, before] of dependencies) {
    next[before!]!.push(task!);
    indegree[task!]!++;
  }
  const ready = indegree.flatMap((d, i) => (d === 0 ? [i] : []));
  let done = 0;
  while (ready.length) {
    const t = ready.pop()!;
    done++;
    for (const u of next[t]!) if (--indegree[u]! === 0) ready.push(u);
  }
  return done === n;
}

export const taskDependencies: ProblemDefinition = {
  slug: 'task-dependencies',
  title: 'Can the Build Finish?',
  difficulty: 'medium',
  tags: ['graphs', 'topological-sort'],
  statement: `A build system has \`n\` tasks numbered \`0\` to \`n - 1\`. Each entry \`[a, b]\` in \`dependencies\` means task \`a\` can only start after task \`b\` has finished.

Return \`true\` if there is an order in which every task can finish, or \`false\` if some tasks wait on each other forever.`,
  functionName: 'canFinish',
  params: [
    { name: 'n', type: 'int' },
    { name: 'dependencies', type: 'int[][]' },
  ],
  returns: 'bool',
  outputFormat: '`true` or `false`.',
  constraints: ['1 ≤ n ≤ 10^4', '0 ≤ dependencies.length ≤ 5 · 10^4', '0 ≤ a, b < n and a ≠ b'],
  examples: [
    {
      args: [
        3,
        [
          [1, 0],
          [2, 1],
        ],
      ],
      output: true,
      explanation: 'Run 0, then 1, then 2.',
    },
    {
      args: [
        2,
        [
          [0, 1],
          [1, 0],
        ],
      ],
      output: false,
      explanation: '0 waits for 1 and 1 waits for 0.',
    },
  ],
  hidden: () => {
    const r = rng(909);
    /** Edges that only point from a later to an earlier task in a shuffled order: no cycles. */
    const acyclic = (n: number, m: number) => {
      const order = Array.from({ length: n }, (_, i) => i).sort(() => r.next() - 0.5);
      return Array.from({ length: m }, () => {
        const i = r.int(1, n - 1);
        const j = r.int(0, i - 1);
        return [order[i]!, order[j]!];
      });
    };
    const withCycle = (n: number, m: number) => {
      const edges = acyclic(n, m);
      const a = r.int(0, n - 1);
      const b = (a + 1 + r.int(0, n - 2)) % n;
      return [...edges, [a, b], [b, a]];
    };
    return [
      [1, []],
      [
        4,
        [
          [1, 0],
          [2, 0],
          [3, 1],
          [3, 2],
        ],
      ],
      [
        3,
        [
          [0, 1],
          [1, 2],
          [2, 0],
        ],
      ],
      [50, acyclic(50, 120)],
      [50, withCycle(50, 120)],
      [10_000, acyclic(10_000, 50_000)],
      [10_000, withCycle(10_000, 49_000)],
    ];
  },
  reference: reference as ProblemDefinition['reference'],
  hints: [
    'Think of tasks as nodes and requirements as arrows. When can the tasks not all finish?',
    'Repeatedly run any task with no unfinished requirements (Kahn’s algorithm). If some tasks never become runnable, there is a cycle.',
  ],
};
