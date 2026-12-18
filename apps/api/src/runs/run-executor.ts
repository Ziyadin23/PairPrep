import { Inject, Injectable } from '@nestjs/common';
import {
  type LanguageId,
  outputsMatch,
  type RunResult,
  type RunStatus,
  type SubmissionResult,
  type TestCaseResult,
  truncateUtf8,
} from '@pairprep/shared';
import { APP_CONFIG, type AppConfig } from '../config';
import { ProblemsService } from '../problems/problems.service';
import { compileErrorResult, PistonClient, stripTypeScript } from './piston.client';
import type { RunJob } from './run-queue';

/** How much of a visible case's input, output and stderr is sent back. */
const CASE_TEXT_MAX = 2048;

/** After one of these, unstarted remaining cases are skipped to save runner capacity. */
const STOP_STATUSES: RunStatus[] = ['COMPILE_ERROR', 'TIMEOUT', 'INTERNAL_ERROR'];

interface NormalizedCase {
  input: string;
  expected?: string;
  hidden: boolean;
}

/** Executes one queued job inside the sandbox. */
@Injectable()
export class RunExecutor {
  constructor(
    private readonly piston: PistonClient,
    private readonly problems: ProblemsService,
    @Inject(APP_CONFIG) private readonly config: Pick<AppConfig, 'SUBMISSION_CASE_CONCURRENCY'>,
  ) {}

  async execute(job: RunJob): Promise<RunResult | SubmissionResult> {
    switch (job.kind) {
      case 'run':
        return this.piston.execute({ language: job.language, code: job.code, stdin: job.stdin });
      case 'test':
        return this.runCases(
          job.language,
          job.code,
          job.problemSlug,
          this.problems.testCases(job.problemSlug),
        );
      case 'custom-test':
        return this.runCases(
          job.language,
          job.code,
          'custom',
          job.cases.map((c) => ({
            input: c.input,
            expected: c.expected,
            hidden: false,
          })),
        );
    }
  }

  /**
   * Runs test cases with bounded concurrency after checking case 0 first
   * (so compile errors still fail fast without launching parallel cases).
   * Results are always returned in original case order.
   */
  private async runCases(
    language: LanguageId,
    code: string,
    problemSlug: string,
    cases: NormalizedCase[],
  ): Promise<SubmissionResult> {
    const results: TestCaseResult[] = new Array<TestCaseResult>(cases.length);
    if (cases.length === 0) {
      return { problemSlug, passed: 0, total: 0, cases: [] };
    }

    // Strip TypeScript once per submission instead of once per test case.
    let execLanguage: LanguageId = language;
    let execCode = code;
    if (language === 'typescript') {
      const stripped = await stripTypeScript(code);
      if ('error' in stripped) {
        const compileErr = compileErrorResult(stripped.error);
        results[0] = toCaseResult(0, cases[0]!, compileErr);
        for (let i = 1; i < cases.length; i++) results[i] = rejectedCase(i, cases[i]!);
        return summarize(problemSlug, results);
      }
      execLanguage = 'javascript';
      execCode = stripped.code;
    }

    // Run case 0 alone first so a compile error or timeout skips the remaining cases.
    const firstRun = await this.piston.execute({
      language: execLanguage,
      code: execCode,
      stdin: cases[0]!.input,
    });
    results[0] = toCaseResult(0, cases[0]!, firstRun);
    if (STOP_STATUSES.includes(firstRun.status)) {
      for (let i = 1; i < cases.length; i++) results[i] = rejectedCase(i, cases[i]!);
      return summarize(problemSlug, results);
    }

    // Execute remaining cases with bounded concurrency, preserving case order.
    const concurrency = Math.max(
      1,
      Math.min(this.config.SUBMISSION_CASE_CONCURRENCY, cases.length - 1),
    );
    let nextIndex = 1;
    let stopped = false;

    const worker = async () => {
      while (true) {
        const index = nextIndex++;
        if (index >= cases.length) return;
        const testCase = cases[index]!;
        if (stopped) {
          results[index] = rejectedCase(index, testCase);
          continue;
        }
        const run = await this.piston.execute({
          language: execLanguage,
          code: execCode,
          stdin: testCase.input,
        });
        results[index] = toCaseResult(index, testCase, run);
        if (STOP_STATUSES.includes(run.status)) stopped = true;
      }
    };

    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    return summarize(problemSlug, results);
  }
}

function toCaseResult(index: number, testCase: NormalizedCase, run: RunResult): TestCaseResult {
  const hasExpected = testCase.expected !== undefined;
  const passed =
    run.status === 'OK' && (!hasExpected || outputsMatch(run.stdout, testCase.expected!));
  return {
    index,
    hidden: testCase.hidden,
    passed,
    status: run.status,
    durationMs: run.durationMs,
    ...(testCase.hidden
      ? {}
      : {
          input: clip(testCase.input.trimEnd()),
          ...(hasExpected ? { expected: testCase.expected } : {}),
          actual: clip(run.stdout),
          stderr: clip(run.stderr),
        }),
  };
}

function rejectedCase(index: number, testCase: NormalizedCase): TestCaseResult {
  return {
    index,
    hidden: testCase.hidden,
    passed: false,
    status: 'REJECTED',
    durationMs: 0,
  };
}

function summarize(problemSlug: string, results: TestCaseResult[]): SubmissionResult {
  return {
    problemSlug,
    passed: results.filter((r) => r.passed).length,
    total: results.length,
    cases: results,
  };
}

function clip(text: string): string {
  return truncateUtf8(text, CASE_TEXT_MAX).text;
}
