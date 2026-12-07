import type { ProblemDefinition } from '../types';
import { rng } from './random';

function reference(log: string): number {
  const last = new Map<string, number>();
  let best = 0;
  let start = 0;
  for (let i = 0; i < log.length; i++) {
    const prev = last.get(log[i]!);
    if (prev !== undefined && prev >= start) start = prev + 1;
    last.set(log[i]!, i);
    best = Math.max(best, i - start + 1);
  }
  return best;
}

export const longestRunWithoutRepeats: ProblemDefinition = {
  slug: 'longest-run-without-repeats',
  title: 'Longest Run Without Repeats',
  difficulty: 'medium',
  tags: ['strings', 'sliding-window', 'hashing'],
  statement: `A playlist is written as a string \`log\`, one character per song. A listener wants the longest stretch of **consecutive** songs in which no song plays twice.

Return the length of that stretch.`,
  functionName: 'longestRunWithoutRepeats',
  params: [{ name: 'log', type: 'string' }],
  returns: 'int',
  outputFormat: 'A single integer.',
  constraints: ['0 ≤ log.length ≤ 5 · 10^4', 'log contains printable ASCII characters'],
  examples: [
    { args: ['abcabcd'], output: 4, explanation: '`abcd` at the end.' },
    { args: ['zzzz'], output: 1 },
    { args: ['pwwkep'], output: 4, explanation: '`wkep`.' },
  ],
  hidden: () => {
    const r = rng(404);
    const letters = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const word = (n: number, alphabet: string) =>
      Array.from({ length: n }, () => alphabet[r.int(0, alphabet.length - 1)]).join('');
    return [
      [''],
      ['a'],
      ['abba'],
      ['dvdf'],
      [word(50, 'abc')],
      [word(500, letters)],
      [word(50_000, letters)],
      [letters + letters],
    ];
  },
  reference: reference as ProblemDefinition['reference'],
  hints: [
    'Keep a window of songs with no repeats and slide it forward. When does its left edge have to move?',
    'Remember the last position of every song; when a repeat appears inside the window, jump the left edge just past it.',
  ],
};
