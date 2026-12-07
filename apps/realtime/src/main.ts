import { existsSync } from 'node:fs';
import path from 'node:path';
import { createPrismaClient } from '@pairprep/db';
import { loadConfig } from './config.js';
import { startRealtimeServer } from './server.js';

// In development, read the repository's .env. In containers the environment is set directly.
const envFile = path.resolve(import.meta.dirname, '../../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

async function main(): Promise<void> {
  const config = loadConfig();
  const prisma = createPrismaClient(config.DATABASE_URL);
  const server = await startRealtimeServer({ config, prisma });
  console.log(`[realtime ${config.INSTANCE_ID}] listening on :${server.port}`);

  let stopping = false;
  const stop = async (signal: string) => {
    if (stopping) return;
    stopping = true;
    console.log(`[realtime ${config.INSTANCE_ID}] ${signal}: saving rooms and shutting down`);
    await server.close();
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
