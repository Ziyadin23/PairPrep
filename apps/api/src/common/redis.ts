import { Inject, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';

export const REDIS = Symbol('REDIS');

export const InjectRedis = () => Inject(REDIS);

const logger = new Logger('Redis');

/**
 * Fast-failing client for request-path Redis operations (/health, rate limits,
 * analytics) so a Redis outage returns errors promptly instead of hanging.
 */
export function createFastRedis(url: string): Redis {
  const client = new Redis(url, {
    maxRetriesPerRequest: 1,
    connectTimeout: 2_000,
    commandTimeout: 2_000,
    retryStrategy: (times) => Math.min(times * 200, 2_000),
  });
  client.on('error', (err) => logger.warn(`Redis error: ${err.message}`));
  return client;
}

/**
 * Blocking-friendly client required by BullMQ queues, events and workers
 * (`maxRetriesPerRequest: null`).
 */
export function createQueueRedis(url: string): Redis {
  const client = new Redis(url, {
    maxRetriesPerRequest: null,
    retryStrategy: (times) => Math.min(times * 200, 2_000),
  });
  client.on('error', (err) => logger.warn(`Queue Redis error: ${err.message}`));
  return client;
}

export type { Redis };
