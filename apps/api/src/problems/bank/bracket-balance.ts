import type { ProblemDefinition } from '../types';
import { rng } from './random';

const PAIRS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };

function reference(text: string): boolean {
  const stack: string[] = [];
  for (const ch of text) {
    if (ch === '(' || ch === '[' || ch === '{') stack.push(ch);
    else if (PAIRS[ch] && stack.pop() !== PAIRS[ch]) return false;
  }
  return stack.length === 0;
}

function balanced(r: ReturnType<typeof rng>, pairs: number): string {
  if (pairs === 0) return '';
  const [open, close] = r.pick([
    ['(', ')'],
    ['[', ']'],
    ['{', '}'],
  ] as const);
  const inside = r.int(0, pairs - 1);
  return open + balanced(r, inside) + close + balanced(r, pairs - 1 - inside);
}

export const bracketBalance: ProblemDefinition = {
  slug: 'bracket-balance',
  title: 'Bracket Balance',
  difficulty: 'easy',
  tags: ['strings', 'stack'],
  statement: `A config file linter needs to know whether the brackets in a line are balanced. The line \`text\` contains only the characters \`()[]{}\`.

The brackets are balanced when every opening bracket is closed by the same kind of bracket, and pairs close in the reverse order they were opened. An empty line counts as balanced.

Return \`true\` if \`text\` is balanced, otherwise \`false\`.`,
  functionName: 'bracketBalance',
  params: [{ name: 'text', type: 'string' }],
  returns: 'bool',
  outputFormat: '`true` or `false`.',
  constraints: ['0 ≤ text.length ≤ 10^4', 'text contains only ()[]{}'],
  examples: [
    { args: ['([]{})'], output: true },
    { args: ['([)]'], output: false, explanation: 'The `[` is closed by `)`.' },
    { args: ['(('], output: false, explanation: 'Two brackets are never closed.' },
  ],
  hidden: () => {
    const r = rng(202);
    const cases: unknown[][] = [[''], [')'], ['{}'], ['}{']];
    for (const n of [5, 40, 400, 5000]) {
      const good = balanced(r, n);
      cases.push([good]);
      const pos = r.int(0, good.length - 1);
      const swapped = good[pos] === ')' ? ']' : good[pos] === '(' ? '{' : ')';
      cases.push([good.slice(0, pos) + swapped + good.slice(pos + 1)]);
    }
    return cases;
  },
  reference: reference as ProblemDefinition['reference'],
  hints: [
    'The most recently opened bracket is the one that must close next.',
    'Push opening brackets on a stack; on a closing bracket, pop and check that the kinds match.',
  ],
};
