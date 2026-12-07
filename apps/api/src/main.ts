import 'reflect-metadata';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { Logger } from '@nestjs/common';
import { createApp } from './app.factory';
import { APP_CONFIG, type AppConfig } from './config';

// In development, read the repository's .env. In containers the environment is set directly.
const envFile = path.resolve(__dirname, '../../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

async function bootstrap(): Promise<void> {
  const app = await createApp();
  const config = app.get<AppConfig>(APP_CONFIG);
  await app.listen(config.API_PORT, '0.0.0.0');
  Logger.log(`API listening on :${config.API_PORT}`, 'Bootstrap');
}

void bootstrap();
