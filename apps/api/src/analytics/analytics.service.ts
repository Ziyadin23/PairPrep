import { Injectable, Logger } from '@nestjs/common';
import { incrementMetric, type Metric } from '@pairprep/db';
import { PrismaService } from '../common/prisma.service';

/** Anonymous daily counters. Never pass identifiers here: only a metric name and a number. */
@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Adds `by` to today's counter. Failures are logged, never surfaced to users. */
  async increment(metric: Metric, by = 1): Promise<void> {
    try {
      await incrementMetric(this.prisma, metric, by);
    } catch (err) {
      this.logger.warn(`Could not record metric ${metric}: ${String(err)}`);
    }
  }
}
