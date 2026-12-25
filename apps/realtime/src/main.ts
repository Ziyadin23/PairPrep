import { existsSync } from 'node:fs';
import path from 'node:path';
import { createPrismaClient } from '@pairprep/db';
import { Redis } from 'ioredis';
import { loadConfig } from './config.js';
import { startPresenceReporter } from './presence.js';
import { noopRelay, type Relay } from './relay.js';
import { RedisRelay } from './relay-redis.js';
import { startRealtimeServer } from './server.js';

// In development, read the repository's .env. In containers the environment is set directly.
const envFile = path.resolve(import.meta.dirname, '../../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

async function main(): Promise<void> {
  const config = loadConfig();
  const log = (m: string) => console.log(`[realtime ${config.INSTANCE_ID}] ${m}`);
  const prisma = createPrismaClient(config.DATABASE_URL);

  // With Redis, instances relay updates to each other; without it, run a single instance.
  const relay: Relay = config.REDIS_URL
    ? new RedisRelay(config.REDIS_URL, config.INSTANCE_ID, log)
    : noopRelay;
  const server = await startRealtimeServer({ config, prisma, relay, log });
  log(`listening on :${server.port}${config.REDIS_URL ? ' (Redis relay on)' : ''}`);

  const redis = config.REDIS_URL
    ? new Redis(config.REDIS_URL, {
        maxRetriesPerRequest: 1,
        connectTimeout: 2_000,
        commandTimeout: 2_000,
        retryStrategy: (times) => Math.min(times * 200, 2_000),
      })
    : null;
  redis?.on('error', (err) => log(`presence redis error: ${err.message}`));
  const stopPresence = startPresenceReporter({
    redis,
    prisma,
    instanceId: config.INSTANCE_ID,
    connections: () => server.registry.stats().connections,
    log,
  });

  let stopping = false;
  const stop = async (signal: string) => {
    if (stopping) return;
    stopping = true;
    log(`${signal}: saving rooms and shutting down`);
    // Each step below is bounded, but a connection that never answers must not keep the
    // process around until it is killed (stop_grace_period is 20 s).
    setTimeout(() => {
      log('shutdown took too long, exiting');
      process.exit(1);
    }, 18_000).unref();
    await stopPresence();
    await server.close();
    await relay.close();
    await redis?.quit();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGTERM', () => void stop('SIGTERM'));
  process.on('SIGINT', () => void stop('SIGINT'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
