import { Controller, Get } from '@nestjs/common';
import {
  type AnalyticsSummary,
  type DailyMetricPoint,
  REALTIME_CONNECTIONS_KEY_PREFIX,
} from '@pairprep/shared';
import { PrismaService } from '../common/prisma.service';
import { InjectRedis, type Redis } from '../common/redis';

const DAYS = 30;

/** Anonymous usage counts for the public stats page. */
@Controller('analytics')
export class AnalyticsController {
  constructor(
    private readonly prisma: PrismaService,
    @InjectRedis() private readonly redis: Redis,
  ) {}

  @Get('summary')
  async summary(): Promise<AnalyticsSummary> {
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    since.setUTCDate(since.getUTCDate() - (DAYS - 1));

    const [rows, totals, peak, activeUsers] = await Promise.all([
      this.prisma.dailyMetric.findMany({ where: { day: { gte: since } } }),
      this.prisma.dailyMetric.groupBy({ by: ['metric'], _sum: { value: true } }),
      this.prisma.dailyMetric.aggregate({
        where: { metric: 'peak_concurrent' },
        _max: { value: true },
      }),
      this.activeUsers(),
    ]);

    const days: DailyMetricPoint[] = [];
    for (let i = 0; i < DAYS; i++) {
      const day = new Date(since);
      day.setUTCDate(since.getUTCDate() + i);
      const key = day.toISOString().slice(0, 10);
      const value = (metric: string) =>
        rows.find((r) => r.metric === metric && r.day.toISOString().slice(0, 10) === key)?.value ??
        0;
      days.push({
        day: key,
        roomsCreated: value('rooms_created'),
        sessions: value('sessions'),
        runs: value('runs'),
        peakConcurrent: value('peak_concurrent'),
      });
    }

    const sum = (metric: string) => totals.find((t) => t.metric === metric)?._sum.value ?? 0;
    return {
      totals: {
        roomsCreated: sum('rooms_created'),
        sessions: sum('sessions'),
        runs: sum('runs'),
        peakConcurrent: peak._max.value ?? 0,
      },
      activeUsers,
      days,
    };
  }

  /** Sum of the connection counts each realtime instance reports (keys expire if an instance dies). */
  private async activeUsers(): Promise<number> {
    let cursor = '0';
    let total = 0;
    do {
      const [next, keys] = await this.redis.scan(
        cursor,
        'MATCH',
        `${REALTIME_CONNECTIONS_KEY_PREFIX}*`,
        'COUNT',
        100,
      );
      cursor = next;
      if (keys.length > 0) {
        total += (await this.redis.mget(...keys)).reduce((s, v) => s + (Number(v) || 0), 0);
      }
    } while (cursor !== '0');
    return total;
  }
}
