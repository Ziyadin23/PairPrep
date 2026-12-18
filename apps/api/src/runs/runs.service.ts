import { Injectable, Logger } from '@nestjs/common';
import type { RunKind, RunStatus } from '@pairprep/db';
import type {
  CustomTestsInput,
  ResultAttestation,
  RunInput,
  SignedRunResult,
  SignedSubmissionResult,
  SubmissionInput,
  SubmissionResult,
  TokenClaims,
} from '@pairprep/shared';
import { NotFoundException } from '@nestjs/common';
import { sha256Hex } from '@pairprep/shared/server';
import { ProblemsService } from '../problems/problems.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { PrismaService } from '../common/prisma.service';
import { SigningService } from '../common/signing.service';
import { RateLimitService } from '../ratelimit/ratelimit.service';
import { runBuckets } from './run-limits';
import { RunQueue } from './run-queue';

@Injectable()
export class RunsService {
  private readonly logger = new Logger(RunsService.name);

  constructor(
    private readonly queue: RunQueue,
    private readonly rateLimit: RateLimitService,
    private readonly prisma: PrismaService,
    private readonly analytics: AnalyticsService,
    private readonly problems: ProblemsService,
    private readonly signing: SigningService,
  ) {}

  async run(claims: TokenClaims, ip: string, input: RunInput): Promise<SignedRunResult> {
    await this.rateLimit.enforce(runBuckets(claims, ip));
    const result = await this.queue.run({ kind: 'run', ...input });
    await this.record(claims, 'RUN', input.language, result.status, {
      exitCode: result.exitCode,
      durationMs: result.durationMs,
    });
    return {
      ...result,
      signed: this.attest(claims, 'run', input.language, result, {
        codeSha256: sha256Hex(input.code),
        stdinSha256: sha256Hex(input.stdin ?? ''),
      }),
    };
  }

  async submit(
    claims: TokenClaims,
    ip: string,
    input: SubmissionInput,
  ): Promise<SignedSubmissionResult> {
    if (!this.problems.exists(input.problemSlug)) throw new NotFoundException('Problem not found');
    await this.rateLimit.enforce(runBuckets(claims, ip));
    const result = await this.queue.run({ kind: 'test', ...input });
    await this.record(claims, 'TEST', input.language, submissionStatus(result), {
      passed: result.passed,
      total: result.total,
      durationMs: result.cases.reduce((sum, c) => sum + c.durationMs, 0),
    });
    return {
      ...result,
      signed: this.attest(claims, 'test', input.language, result, {
        codeSha256: sha256Hex(input.code),
      }),
    };
  }

  async customTests(
    claims: TokenClaims,
    ip: string,
    input: CustomTestsInput,
  ): Promise<SignedSubmissionResult> {
    await this.rateLimit.enforce(runBuckets(claims, ip));
    const result = await this.queue.run({ kind: 'custom-test', ...input });
    await this.record(claims, 'TEST', input.language, submissionStatus(result), {
      passed: result.passed,
      total: result.total,
      durationMs: result.cases.reduce((sum, c) => sum + c.durationMs, 0),
    });
    return {
      ...result,
      signed: this.attest(claims, 'custom-test', input.language, result, {
        codeSha256: sha256Hex(input.code),
      }),
    };
  }

  /**
   * Signs the result for the participant's room, so that browsers can tell a
   * real result from one written into the shared document by hand.
   */
  private attest<T extends ResultAttestation['type']>(
    claims: TokenClaims,
    type: T,
    language: ResultAttestation['language'],
    result: Extract<ResultAttestation, { type: T }>['result'],
    hashes: { codeSha256: string; stdinSha256?: string },
  ) {
    return this.signing.sign({
      v: 1,
      type,
      rid: claims.rid,
      by: claims.name,
      at: Date.now(),
      language,
      ...hashes,
      result,
    });
  }

  /** Stores run metadata (never code or output) and bumps the anonymous counter. */
  async record(
    claims: TokenClaims,
    kind: RunKind,
    language: string,
    status: RunStatus,
    extra: { exitCode?: number | null; durationMs?: number; passed?: number; total?: number },
  ): Promise<void> {
    try {
      await Promise.all([
        this.prisma.codeRun.create({
          data: { roomId: claims.rid, participantId: claims.pid, language, kind, status, ...extra },
        }),
        this.prisma.room
          .update({ where: { id: claims.rid }, data: { lastActiveAt: new Date() } })
          .catch(() => undefined),
      ]);
    } catch (err) {
      this.logger.warn(`Could not record run: ${String(err)}`);
    }
    await this.analytics.increment('runs');
  }
}

/**
 * One status for a whole submission: the first error a case hit, otherwise
 * WRONG_ANSWER if any case printed the wrong output, otherwise OK.
 */
export function submissionStatus(result: SubmissionResult): RunStatus {
  const error = result.cases.find((c) => !c.passed && c.status !== 'OK');
  if (error) return error.status;
  return result.passed < result.total ? 'WRONG_ANSWER' : 'OK';
}
