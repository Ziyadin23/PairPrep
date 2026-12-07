import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.string().default('development'),
  API_PORT: z.coerce.number().int().default(4000),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  TOKEN_SECRET: z.string().min(16, 'TOKEN_SECRET must be at least 16 characters'),
  WEB_ORIGIN: z.string().default('http://localhost:3000'),
  PISTON_URL: z.string().default('http://localhost:2000'),
  RUN_CONCURRENCY: z.coerce.number().int().min(1).default(4),
  RUN_QUEUE_MAX: z.coerce.number().int().min(1).default(50),
  /** Set to 0 to run the API without a run worker (for example when workers run elsewhere). */
  RUN_WORKER: z
    .enum(['0', '1', 'true', 'false'])
    .default('1')
    .transform((v) => v === '1' || v === 'true'),
  /** Rooms one IP address can create per minute (also the burst size). */
  ROOMS_PER_MINUTE: z.coerce.number().int().min(1).default(10),
  TRUST_PROXY: z
    .enum(['0', '1', 'true', 'false'])
    .default('0')
    .transform((v) => v === '1' || v === 'true'),
});

export type AppConfig = z.infer<typeof envSchema>;

export const APP_CONFIG = Symbol('APP_CONFIG');

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${details}`);
  }
  return parsed.data;
}
