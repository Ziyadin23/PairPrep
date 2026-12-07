import { maxMetric, type PrismaClient } from '@pairprep/db';
import { REALTIME_CONNECTIONS_KEY_PREFIX as KEY_PREFIX } from '@pairprep/shared';
import type { Redis } from 'ioredis';

const REPORT_EVERY_MS = 10_000;
const KEY_TTL_SECONDS = 30;

/** Total live connections across all instances (each instance reports its own count). */
export async function totalConnections(redis: Redis): Promise<number> {
  let cursor = '0';
  let total = 0;
  do {
    const [next, keys] = await redis.scan(cursor, 'MATCH', `${KEY_PREFIX}*`, 'COUNT', 100);
    cursor = next;
    if (keys.length > 0) {
      const values = await redis.mget(...keys);
      total += values.reduce((sum, v) => sum + (Number(v) || 0), 0);
    }
  } while (cursor !== '0');
  return total;
}

/**
 * Every 10 seconds, publishes this instance's connection count to Redis (with a
 * TTL, so a crashed instance drops out) and records the day's peak of the total.
 * Only counts are stored: no identities.
 */
export function startPresenceReporter(options: {
  redis: Redis;
  prisma: PrismaClient;
  instanceId: string;
  connections: () => number;
  log: (message: string) => void;
}): () => Promise<void> {
  const { redis, prisma, instanceId, connections, log } = options;
  const report = async () => {
    try {
      await redis.set(`${KEY_PREFIX}${instanceId}`, connections(), 'EX', KEY_TTL_SECONDS);
      await maxMetric(prisma, 'peak_concurrent', await totalConnections(redis));
    } catch (err) {
      log(`presence report failed: ${String(err)}`);
    }
  };
  void report();
  const timer = setInterval(() => void report(), REPORT_EVERY_MS);
  return async () => {
    clearInterval(timer);
    await redis.del(`${KEY_PREFIX}${instanceId}`).catch(() => undefined);
  };
}
