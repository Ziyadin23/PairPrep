import {
  GatewayTimeoutException,
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import type {
  CustomTestCaseInput,
  LanguageId,
  RunResult,
  SubmissionResult,
} from '@pairprep/shared';
import { Queue, QueueEvents, Worker } from 'bullmq';
import { withDeadline } from '../common/deadline';
import { createQueueRedis, type Redis } from '../common/redis';
import { APP_CONFIG, type AppConfig } from '../config';
import { RunExecutor } from './run-executor';

export type RunJob =
  | { kind: 'run'; language: LanguageId; code: string; stdin?: string }
  | { kind: 'test'; language: LanguageId; code: string; problemSlug: string }
  | { kind: 'custom-test'; language: LanguageId; code: string; cases: CustomTestCaseInput[] };

export type RunJobResult<J extends RunJob> = J extends { kind: 'run' }
  ? RunResult
  : SubmissionResult;

const QUEUE_NAME = 'runs';
/**
 * Bounded-concurrency queue for code execution. Requests wait for their own
 * job; the worker runs at most RUN_CONCURRENCY jobs at once per API instance.
 */
@Injectable()
export class RunQueue implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RunQueue.name);
  private queue!: Queue<RunJob>;
  private events!: QueueEvents;
  private worker?: Worker<RunJob>;
  private readonly connections: Redis[] = [];
  /** How long a request waits for its job, queue time included. */
  waitTimeoutMs = 90_000;
  /** How long shutdown waits for running jobs. Containers get 10 s before they are killed. */
  closeTimeoutMs = 8_000;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly executor: RunExecutor,
  ) {}

  async onModuleInit(): Promise<void> {
    const connection = () => {
      const client = createQueueRedis(this.config.REDIS_URL);
      this.connections.push(client);
      return client;
    };
    this.queue = new Queue<RunJob>(QUEUE_NAME, { connection: connection() });
    this.events = new QueueEvents(QUEUE_NAME, { connection: connection() });
    await this.events.waitUntilReady();
    if (this.config.RUN_WORKER) {
      this.worker = new Worker<RunJob>(QUEUE_NAME, (job) => this.executor.execute(job.data), {
        connection: connection(),
        concurrency: this.config.RUN_CONCURRENCY,
      });
      this.worker.on('failed', (job, err) =>
        this.logger.error(`Run job ${job?.id} failed: ${err.message}`),
      );
      await this.worker.waitUntilReady();
    }
  }

  async onModuleDestroy(): Promise<void> {
    const closeQueue = async () => {
      await this.worker?.close();
      await this.events?.close();
      await this.queue?.close();
    };
    // While Redis is unreachable, BullMQ and `quit` would wait for it to come back.
    await withDeadline(closeQueue(), this.closeTimeoutMs).catch((err) =>
      this.logger.warn(`Run queue did not close cleanly: ${String(err)}`),
    );
    // BullMQ treats externally supplied ioredis instances as shared and does not close them.
    await Promise.all(
      this.connections.map((c) => withDeadline(c.quit(), 1_000).catch(() => c.disconnect())),
    );
    this.connections.length = 0;
  }

  async run<J extends RunJob>(job: J): Promise<RunJobResult<J>> {
    const waiting = await this.queue.getWaitingCount();
    if (waiting >= this.config.RUN_QUEUE_MAX) {
      throw new ServiceUnavailableException('The code runner is busy. Try again in a few seconds.');
    }
    const added = await this.queue.add(job.kind, job, {
      // Remove completed jobs immediately so user code/output does not sit in Redis AOF.
      removeOnComplete: true,
      removeOnFail: { age: 60, count: 50 },
    });
    try {
      return (await added.waitUntilFinished(this.events, this.waitTimeoutMs)) as RunJobResult<J>;
    } catch (err) {
      if (String(err).includes('timed out')) {
        // Nobody is waiting for the result any more, so don't spend runner time on it.
        // (This fails if the job has already started; then it just finishes.) Not awaited:
        // without Redis it would only settle once the connection is back.
        void added.remove().catch(() => undefined);
        throw new GatewayTimeoutException('The run waited too long in the queue. Try again.');
      }
      throw err;
    }
  }

  /** Jobs waiting plus jobs running; used by tests and health output. */
  async depth(): Promise<{ waiting: number; active: number }> {
    const counts = await this.queue.getJobCounts('waiting', 'active');
    return { waiting: counts.waiting ?? 0, active: counts.active ?? 0 };
  }
}
