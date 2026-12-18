import type { RunResult, SubmissionResult } from '@pairprep/shared';
import { describe, expect, it } from 'vitest';
import { SigningService } from '../common/signing.service';
import type { AppConfig } from '../config';
import { ProblemsService } from '../problems/problems.service';
import type { PistonClient } from './piston.client';
import { RunExecutor } from './run-executor';

function okRun(stdout: string, durationMs = 5): RunResult {
  return {
    status: 'OK',
    stdout,
    stderr: '',
    exitCode: 0,
    signal: null,
    durationMs,
    truncated: false,
  };
}

describe('RunExecutor', () => {
  const problems = new ProblemsService(
    new SigningService({ TOKEN_SECRET: 'unit-test-secret-0123456789' } as AppConfig),
  );

  it('runs case 0 first, then remaining cases in parallel while preserving exact case order', async () => {
    const active = { current: 0, max: 0 };
    const calls: string[] = [];
    const fakePiston = {
      async execute({ stdin }: { stdin?: string }): Promise<RunResult> {
        calls.push(stdin ?? '');
        active.current++;
        active.max = Math.max(active.max, active.current);
        // Vary delays so later cases resolve out of order.
        await new Promise((r) => setTimeout(r, stdin === '1' ? 40 : 10));
        active.current--;
        return okRun(`${stdin ?? ''}\n`, 10);
      },
    } as unknown as PistonClient;

    const executor = new RunExecutor(fakePiston, problems, { SUBMISSION_CASE_CONCURRENCY: 3 });
    const res = (await executor.execute({
      kind: 'custom-test',
      language: 'python',
      code: 'print(input())',
      cases: [
        { input: '0', expected: '0' },
        { input: '1', expected: '1' },
        { input: '2', expected: '2' },
        { input: '3', expected: 'wrong' },
        { input: '4' },
      ],
    })) as SubmissionResult;

    expect(calls[0]).toBe('0');
    expect(active.max).toBeGreaterThan(1);
    expect(active.max).toBeLessThanOrEqual(3);
    expect(res.cases.map((c) => c.index)).toEqual([0, 1, 2, 3, 4]);
    expect(res.cases.map((c) => c.passed)).toEqual([true, true, true, false, true]);
    expect(res.passed).toBe(4);
    expect(res.total).toBe(5);
  });

  it('short-circuits immediately when case 0 fails to compile without launching parallel cases', async () => {
    let calls = 0;
    const fakePiston = {
      async execute(): Promise<RunResult> {
        calls++;
        return {
          status: 'COMPILE_ERROR',
          stdout: '',
          stderr: 'syntax error',
          exitCode: 1,
          signal: null,
          durationMs: 2,
          truncated: false,
        };
      },
    } as unknown as PistonClient;

    const executor = new RunExecutor(fakePiston, problems, { SUBMISSION_CASE_CONCURRENCY: 3 });
    const res = (await executor.execute({
      kind: 'test',
      language: 'cpp',
      code: 'int main( {',
      problemSlug: 'pair-with-target-sum',
    })) as SubmissionResult;

    expect(calls).toBe(1);
    expect(res.cases[0]!.status).toBe('COMPILE_ERROR');
    expect(res.cases.slice(1).every((c) => c.status === 'REJECTED')).toBe(true);
  });

  it('strips TypeScript syntax once per submission before calling Piston', async () => {
    const languagesSeen: string[] = [];
    const fakePiston = {
      async execute({ language }: { language: string }): Promise<RunResult> {
        languagesSeen.push(language);
        return okRun('42\n');
      },
    } as unknown as PistonClient;

    const executor = new RunExecutor(fakePiston, problems, { SUBMISSION_CASE_CONCURRENCY: 2 });
    const res = (await executor.execute({
      kind: 'custom-test',
      language: 'typescript',
      code: 'const x: number = 42; console.log(x);',
      cases: [
        { input: '', expected: '42' },
        { input: '', expected: '42' },
      ],
    })) as SubmissionResult;

    expect(res.passed).toBe(2);
    expect(languagesSeen).toEqual(['javascript', 'javascript']);
  });
});
