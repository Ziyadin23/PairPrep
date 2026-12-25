import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { withDeadline } from '../common/deadline';
import { PrismaService } from '../common/prisma.service';
import { InjectRedis, type Redis } from '../common/redis';
import { PistonClient } from '../runs/piston.client';
import { RunQueue } from '../runs/run-queue';

/** Health checks must answer quickly, above all when a dependency does not. */
const CHECK_TIMEOUT_MS = 2_500;

const check = (work: Promise<unknown>): Promise<'ok' | 'down'> =>
  withDeadline(work, CHECK_TIMEOUT_MS).then(
    () => 'ok',
    () => 'down',
  );

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @InjectRedis() private readonly redis: Redis,
    private readonly piston: PistonClient,
    private readonly queue: RunQueue,
  ) {}

  /** Process is up. */
  @Get('live')
  live() {
    return { status: 'ok' };
  }

  /**
   * Process is up and its dependencies answer. The code runner is reported but
   * does not fail readiness: rooms and editing keep working without it.
   */
  @Get()
  async ready() {
    const [db, redis, piston, queue] = await Promise.all([
      check(this.prisma.$queryRaw`SELECT 1`),
      check(this.redis.ping()),
      this.piston.isHealthy().then((ok) => (ok ? 'ok' : 'down')),
      // The queue's Redis client waits for a reconnect instead of failing.
      withDeadline(this.queue.depth(), CHECK_TIMEOUT_MS).catch(() => null),
    ]);
    const body = {
      status: db === 'ok' && redis === 'ok' ? 'ok' : 'degraded',
      db,
      redis,
      piston,
      ...(queue ? { queue } : {}),
    };
    if (body.status !== 'ok') throw new ServiceUnavailableException(body);
    return body;
  }
}
