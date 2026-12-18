import { maxMetric, type PrismaClient } from '@pairprep/db';
import { REALTIME_INSTANCE_TTL_MS, REALTIME_INSTANCES_HASH_KEY } from '@pairprep/shared';
import type { Redis } from 'ioredis';

const REPORT_EVERY_MS = 10_000;

/** Total live connections across all instances stored in a single Redis hash. */
export async function totalConnections(redis: Redis): Promise<number> {
  const entries = await redis.hgetall(REALTIME_INSTANCES_HASH_KEY);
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
    void redis.hdel(REALTIME_INSTANCES_HASH_KEY, ...stale).catch(() => undefined);
  }
  return total;
}

/**
 * Every 10 seconds, publishes this instance's connection count to Redis (or uses
 * local counts when running without Redis) and records the day's peak total.
 * Only counts are stored: no identities.
 */
export function startPresenceReporter(options: {
  redis: Redis | null;
  prisma: PrismaClient;
  instanceId: string;
  connections: () => number;
  log: (message: string) => void;
}): () => Promise<void> {
  const { redis, prisma, instanceId, connections, log } = options;
  const report = async () => {
    try {
      const local = connections();
      let total = local;
      if (redis) {
        await redis.hset(
          REALTIME_INSTANCES_HASH_KEY,
          instanceId,
          JSON.stringify({ count: local, ts: Date.now() }),
        );
        total = await totalConnections(redis);
      }
      await maxMetric(prisma, 'peak_concurrent', total);
    } catch (err) {
      log(`presence report failed: ${String(err)}`);
    }
  };
  void report();
  const timer = setInterval(() => void report(), REPORT_EVERY_MS);
  return async () => {
    clearInterval(timer);
    if (redis) {
      await redis.hdel(REALTIME_INSTANCES_HASH_KEY, instanceId).catch(() => undefined);
    }
  };
}
