import { Module } from '@nestjs/common';
import { AnalyticsModule } from './analytics/analytics.module';
import { CoreModule } from './common/core.module';
import { HealthController } from './health/health.controller';
import { RateLimitModule } from './ratelimit/ratelimit.module';
import { RoomsModule } from './rooms/rooms.module';
import { RunsModule } from './runs/runs.module';

@Module({
  imports: [CoreModule, RateLimitModule, AnalyticsModule, RoomsModule, RunsModule],
  controllers: [HealthController],
})
export class AppModule {}
