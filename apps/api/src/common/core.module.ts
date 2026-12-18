import { Global, Inject, Module, OnApplicationShutdown } from '@nestjs/common';
import { APP_CONFIG, type AppConfig, loadConfig } from '../config';
import { PrismaService } from './prisma.service';
import { createFastRedis, REDIS, type Redis } from './redis';
import { SigningController } from './signing.controller';
import { SigningService } from './signing.service';

/** Config, database, Redis and signing, available everywhere. */
@Global()
@Module({
  controllers: [SigningController],
  providers: [
    { provide: APP_CONFIG, useFactory: () => loadConfig() },
    PrismaService,
    SigningService,
    {
      provide: REDIS,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => createFastRedis(config.REDIS_URL),
    },
  ],
  exports: [APP_CONFIG, PrismaService, REDIS, SigningService],
})
export class CoreModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async onApplicationShutdown(): Promise<void> {
    await this.redis.quit().catch(() => undefined);
  }
}
