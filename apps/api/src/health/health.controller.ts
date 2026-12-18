import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { InjectRedis, type Redis } from '../common/redis';
import { PistonClient } from '../runs/piston.client';
import { RunQueue } from '../runs/run-queue';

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
      this.prisma.$queryRaw`SELECT 1`.then(
        () => 'ok',
        () => 'down',
      ),
      this.redis.ping().then(
        () => 'ok',
        () => 'down',
      ),
      this.piston.isHealthy().then((ok) => (ok ? 'ok' : 'down')),
      this.queue.depth().catch(() => null),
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
