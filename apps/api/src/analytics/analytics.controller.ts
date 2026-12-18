import { Controller, Get, Inject } from '@nestjs/common';
import {
  type AnalyticsSummary,
  type DailyMetricPoint,
  REALTIME_INSTANCE_TTL_MS,
  REALTIME_INSTANCES_HASH_KEY,
} from '@pairprep/shared';
import { PrismaService } from '../common/prisma.service';
import { InjectRedis, type Redis } from '../common/redis';
import { APP_CONFIG, type AppConfig } from '../config';

const DAYS = 30;
const SUMMARY_CACHE_MS = 15_000;

/** Anonymous usage counts for the public stats page. */
@Controller('analytics')
export class AnalyticsController {
  private cached: { value: AnalyticsSummary; at: number } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    @InjectRedis() private readonly redis: Redis,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Get('summary')
  async summary(): Promise<AnalyticsSummary> {
    if (
      this.config.NODE_ENV !== 'test' &&
      this.cached &&
      Date.now() - this.cached.at < SUMMARY_CACHE_MS
    ) {
      return this.cached.value;
    }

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
    const result: AnalyticsSummary = {
      totals: {
        roomsCreated: sum('rooms_created'),
        sessions: sum('sessions'),
        runs: sum('runs'),
        peakConcurrent: peak._max.value ?? 0,
      },
      activeUsers,
      days,
    };
    if (this.config.NODE_ENV !== 'test') this.cached = { value: result, at: Date.now() };
    return result;
  }

  /** Sum of live connections across realtime instances stored in a single Redis hash. */
  private async activeUsers(): Promise<number> {
    try {
      const entries = await this.redis.hgetall(REALTIME_INSTANCES_HASH_KEY);
      const now = Date.now();
      let total = 0;
      const stale: string[] = [];
      for (const [instanceId, raw] of Object.entries(entries)) {
        try {
          const parsed = JSON.parse(raw) as { count?: unknown; ts?: unknown };
          if (
            typeof parsed.count === 'number' &&
            typeof parsed.ts === 'number' &&
            now - parsed.ts <= REALTIME_INSTANCE_TTL_MS
          ) {
            total += parsed.count;
          } else {
            stale.push(instanceId);
          }
        } catch {
          stale.push(instanceId);
        }
      }
      if (stale.length > 0) {
        void this.redis.hdel(REALTIME_INSTANCES_HASH_KEY, ...stale).catch(() => undefined);
      }
      return total;
    } catch {
      return 0;
    }
  }
}
