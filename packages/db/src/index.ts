import { PrismaClient } from '../generated/client';

export * from '../generated/client';

/** Creates a Prisma client. Each service creates one and reuses it. */
export function createPrismaClient(url = process.env.DATABASE_URL): PrismaClient {
  return new PrismaClient({ datasources: url ? { db: { url } } : undefined });
}

export type Metric = 'rooms_created' | 'sessions' | 'runs' | 'peak_concurrent';

type RawExecutor = Pick<PrismaClient, '$executeRaw'>;

/**
 * Adds `by` to today's (UTC) anonymous counter. Metrics carry no identifiers:
 * only a metric name, a day and a number.
 */
export async function incrementMetric(db: RawExecutor, metric: Metric, by = 1): Promise<void> {
  await db.$executeRaw`
    INSERT INTO daily_metrics (day, metric, value)
    VALUES ((now() AT TIME ZONE 'utc')::date, ${metric}, ${by})
    ON CONFLICT (day, metric) DO UPDATE SET value = daily_metrics.value + EXCLUDED.value`;
}

/** Raises today's counter to `value` if it is higher (used for peaks). */
export async function maxMetric(db: RawExecutor, metric: Metric, value: number): Promise<void> {
  await db.$executeRaw`
    INSERT INTO daily_metrics (day, metric, value)
    VALUES ((now() AT TIME ZONE 'utc')::date, ${metric}, ${value})
    ON CONFLICT (day, metric) DO UPDATE SET value = GREATEST(daily_metrics.value, EXCLUDED.value)`;
}
