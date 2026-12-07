import { Injectable } from '@nestjs/common';
import {
  outputsMatch,
  type RunResult,
  type RunStatus,
  type SubmissionResult,
  type TestCaseResult,
  truncateUtf8,
} from '@pairprep/shared';
import { ProblemsService } from '../problems/problems.service';
import { PistonClient } from './piston.client';
import type { RunJob } from './run-queue';

/** How much of an example case's input, output and stderr is sent back. */
const CASE_TEXT_MAX = 2048;

/** After one of these, the remaining cases would fail the same way, so they are skipped. */
const STOP_STATUSES: RunStatus[] = ['COMPILE_ERROR', 'TIMEOUT', 'INTERNAL_ERROR'];

/** Executes one queued job inside the sandbox. */
@Injectable()
export class RunExecutor {
  constructor(
    private readonly piston: PistonClient,
    private readonly problems: ProblemsService,
  ) {}

  async execute(job: RunJob): Promise<RunResult | SubmissionResult> {
    switch (job.kind) {
      case 'run':
        return this.piston.execute({ language: job.language, code: job.code, stdin: job.stdin });
      case 'test':
        return this.runTests(job);
    }
  }

  /** Runs every test case (examples first, then hidden), one sandbox run per case. */
  private async runTests(job: RunJob & { kind: 'test' }): Promise<SubmissionResult> {
    const cases = this.problems.testCases(job.problemSlug);
    const results: TestCaseResult[] = [];
    let stopped: RunStatus | null = null;

    for (const [index, testCase] of cases.entries()) {
      if (stopped) {
        results.push({
          index,
          hidden: testCase.hidden,
          passed: false,
          status: 'REJECTED',
          durationMs: 0,
        });
        continue;
      }
      const run = await this.piston.execute({
        language: job.language,
        code: job.code,
        stdin: testCase.input,
      });
      const passed = run.status === 'OK' && outputsMatch(run.stdout, testCase.expected);
      results.push({
        index,
        hidden: testCase.hidden,
        passed,
        status: run.status,
        durationMs: run.durationMs,
        ...(testCase.hidden
          ? {}
          : {
              input: clip(testCase.input.trimEnd()),
              expected: testCase.expected,
              actual: clip(run.stdout),
              stderr: clip(run.stderr),
            }),
      });
      if (STOP_STATUSES.includes(run.status)) stopped = run.status;
    }

    return {
      problemSlug: job.problemSlug,
      passed: results.filter((r) => r.passed).length,
      total: results.length,
      cases: results,
    };
  }
}

function clip(text: string): string {
  return truncateUtf8(text, CASE_TEXT_MAX).text;
}
