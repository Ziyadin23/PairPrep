import { PrismaClient } from '@prisma/client';

export * from '@prisma/client';

/** Creates a Prisma client. Each service creates one and reuses it. */
export function createPrismaClient(url = process.env.DATABASE_URL): PrismaClient {
  return new PrismaClient({ datasources: url ? { db: { url } } : undefined });
}
