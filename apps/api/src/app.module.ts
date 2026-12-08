import { Module } from '@nestjs/common';
import { AnalyticsModule } from './analytics/analytics.module';
import { CoreModule } from './common/core.module';
import { HealthController } from './health/health.controller';
import { RateLimitModule } from './ratelimit/ratelimit.module';
import { ProblemsModule } from './problems/problems.module';
import { RoomsModule } from './rooms/rooms.module';
import { RunsModule } from './runs/runs.module';
import { TimeController } from './time/time.controller';

@Module({
  imports: [CoreModule, RateLimitModule, AnalyticsModule, RoomsModule, ProblemsModule, RunsModule],
  controllers: [HealthController, TimeController],
})
export class AppModule {}
