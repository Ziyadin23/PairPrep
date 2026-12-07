import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

export type Metric = 'rooms_created' | 'sessions' | 'runs' | 'peak_concurrent';

/** Anonymous daily counters. Never pass identifiers here: only a metric name and a number. */
@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Adds `by` to today's counter. Failures are logged, never surfaced to users. */
  async increment(metric: Metric, by = 1): Promise<void> {
    try {
      await this.prisma.$executeRaw`
        INSERT INTO daily_metrics (day, metric, value)
        VALUES ((now() AT TIME ZONE 'utc')::date, ${metric}, ${by})
        ON CONFLICT (day, metric) DO UPDATE SET value = daily_metrics.value + EXCLUDED.value`;
    } catch (err) {
      this.logger.warn(`Could not record metric ${metric}: ${String(err)}`);
    }
  }
}
