import { Injectable } from '@nestjs/common';
import type { RunResult, SubmissionResult } from '@pairprep/shared';
import { PistonClient } from './piston.client';
import type { RunJob } from './run-queue';

/** Executes one queued job inside the sandbox. */
@Injectable()
export class RunExecutor {
  constructor(private readonly piston: PistonClient) {}

  async execute(job: RunJob): Promise<RunResult | SubmissionResult> {
    switch (job.kind) {
      case 'run':
        return this.piston.execute({ language: job.language, code: job.code, stdin: job.stdin });
      case 'test':
        throw new Error('Test submissions are not supported yet');
    }
  }
}
