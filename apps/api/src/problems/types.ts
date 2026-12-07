import type { Difficulty } from '@pairprep/shared';

/** Value types a problem's parameters and result can have; used to generate starter code. */
export type ValueType = 'int' | 'int[]' | 'int[][]' | 'bool' | 'string' | 'string[]';

export interface Example {
  /** Arguments, in parameter order. */
  args: unknown[];
  /** Written by hand; a unit test checks it against the reference solution. */
  output: unknown;
  explanation?: string;
}

/**
 * A practice problem. Test input is one JSON value per line (one line per
 * parameter); expected output is the JSON of the result. Hidden cases are
 * generated once at startup and their outputs come from `reference`.
 */
export interface ProblemDefinition {
  slug: string;
  title: string;
  difficulty: Difficulty;
  tags: string[];
  /** Markdown: paragraphs, `inline code`, **bold** and "- " lists. */
  statement: string;
  functionName: string;
  params: { name: string; type: ValueType }[];
  returns: ValueType;
  outputFormat: string;
  constraints: string[];
  examples: Example[];
  hidden: () => unknown[][];
  reference: (...args: never[]) => unknown;
  hints: string[];
}
