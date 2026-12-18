import { randomBytes } from 'node:crypto';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.string().default('development'),
  REALTIME_PORT: z.coerce.number().int().default(1234),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().optional(),
  TOKEN_SECRET: z.string().min(16, 'TOKEN_SECRET must be at least 16 characters'),
  /** How often buffered updates are written to Postgres. */
  FLUSH_INTERVAL_MS: z.coerce.number().int().min(10).default(300),
  /** Log rows after the latest snapshot before a new snapshot is written. */
  COMPACT_THRESHOLD: z.coerce.number().int().min(2).default(200),
  /**
   * Total size of a room's stored document updates after which edits are
   * ignored. Generous for any real session; stops a client from filling the
   * database through one room.
   */
  MAX_ROOM_BYTES: z.coerce
    .number()
    .int()
    .min(1024)
    .default(16 * 1024 * 1024),
  /** Maximum simultaneous WebSocket connections allowed in a single room. */
  MAX_ROOM_CONNECTIONS: z.coerce.number().int().min(1).default(50),
  /** How long an empty room stays in memory, so quick reconnects don't reload it. */
  ROOM_IDLE_MS: z.coerce.number().int().min(0).default(10_000),
  INSTANCE_ID: z.string().default(() => randomBytes(4).toString('hex')),
});

export type RealtimeConfig = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): RealtimeConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${details}`);
  }
  return parsed.data;
}
