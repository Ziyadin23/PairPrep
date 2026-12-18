import { type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { APP_CONFIG, type AppConfig } from './config';
import { RateLimitFilter } from './ratelimit/rate-limit.filter';

/** Builds the HTTP app with the same settings in production and in tests. */
export async function createApp(): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    logger: process.env.NODE_ENV === 'test' ? ['error'] : undefined,
  });
  const config = app.get<AppConfig>(APP_CONFIG);

  app.useBodyParser('json', { limit: '256kb' });
  app.set('trust proxy', config.TRUST_PROXY === 0 ? false : config.TRUST_PROXY);
  app.disable('x-powered-by');
  app.enableCors({
    origin: config.WEB_ORIGIN.split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean),
  });
  app.useGlobalFilters(new RateLimitFilter());
  app.enableShutdownHooks();
  return app;
}
