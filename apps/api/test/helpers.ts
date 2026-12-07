import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { createApp } from '../src/app.factory';
import { PrismaService } from '../src/common/prisma.service';
import { REDIS, type Redis } from '../src/common/redis';

export interface TestContext {
  app: INestApplication;
  prisma: PrismaService;
  redis: Redis;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  server: any;
}

export async function startApp(): Promise<TestContext> {
  const app = await createApp();
  await app.init();
  return {
    app,
    prisma: app.get(PrismaService),
    redis: app.get<Redis>(REDIS),
    server: app.getHttpServer(),
  };
}

/** Empties every table and the test Redis database. */
export async function resetState(ctx: TestContext): Promise<void> {
  await ctx.prisma.$executeRawUnsafe(
    'TRUNCATE rooms, doc_updates, doc_snapshots, code_runs, host_notes, daily_metrics CASCADE',
  );
  await ctx.redis.flushdb();
}
