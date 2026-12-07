import { Injectable, NotFoundException } from '@nestjs/common';
import type { ProblemDetail, ProblemSummary } from '@pairprep/shared';
import { PROBLEMS } from './bank';
import { starterCode } from './starter';
import type { ProblemDefinition } from './types';

export interface TestCase {
  input: string;
  expected: string;
  hidden: boolean;
}

/** Encodes arguments as test input: one JSON value per line. */
export function encodeInput(args: unknown[]): string {
  return args.map((a) => JSON.stringify(a)).join('\n') + '\n';
}

interface LoadedProblem {
  definition: ProblemDefinition;
  detail: Omit<ProblemDetail, 'hints'>;
  cases: TestCase[];
}

/**
 * The problem bank, with hidden cases generated and their expected outputs
 * computed once at startup. Hidden case data never leaves this service except
 * to the sandbox.
 */
@Injectable()
export class ProblemsService {
  private readonly problems = new Map<string, LoadedProblem>(
    PROBLEMS.map((p) => [p.slug, load(p)]),
  );

  list(): ProblemSummary[] {
    return [...this.problems.values()].map(({ definition: d }) => ({
      slug: d.slug,
      title: d.title,
      difficulty: d.difficulty,
      tags: d.tags,
    }));
  }

  get(slug: string, options: { includeHints: boolean }): ProblemDetail {
    const problem = this.find(slug);
    return options.includeHints
      ? { ...problem.detail, hints: problem.definition.hints }
      : problem.detail;
  }

  /** Example cases first (shown to users), then hidden ones. */
  testCases(slug: string): TestCase[] {
    return this.find(slug).cases;
  }

  exists(slug: string): boolean {
    return this.problems.has(slug);
  }

  private find(slug: string): LoadedProblem {
    const problem = this.problems.get(slug);
    if (!problem) throw new NotFoundException('Problem not found');
    return problem;
  }
}

function load(definition: ProblemDefinition): LoadedProblem {
  const reference = definition.reference as (...args: unknown[]) => unknown;
  const examples = definition.examples.map((e) => ({
    input: encodeInput(e.args),
    expected: JSON.stringify(e.output),
    hidden: false,
  }));
  const hidden = definition.hidden().map((args) => ({
    input: encodeInput(args),
    expected: JSON.stringify(reference(...structuredClone(args))),
    hidden: true,
  }));
  const detail: Omit<ProblemDetail, 'hints'> = {
    slug: definition.slug,
    title: definition.title,
    difficulty: definition.difficulty,
    tags: definition.tags,
    statement: definition.statement,
    inputFormat: `One JSON value per line: ${definition.params.map((p) => `\`${p.name}\``).join(', then ')}.`,
    outputFormat: definition.outputFormat,
    constraints: definition.constraints,
    examples: definition.examples.map((e) => ({
      input: encodeInput(e.args).trimEnd(),
      output: JSON.stringify(e.output),
      explanation: e.explanation,
    })),
    starterCode: starterCode(definition),
    hiddenTestCount: hidden.length,
  };
  return { definition, detail, cases: [...examples, ...hidden] };
}
