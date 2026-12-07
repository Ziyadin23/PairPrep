import { Module } from '@nestjs/common';
import { PistonClient } from './piston.client';
import { RunExecutor } from './run-executor';
import { RunQueue } from './run-queue';
import { RunsController } from './runs.controller';
import { RunsService } from './runs.service';

@Module({
  controllers: [RunsController],
  providers: [PistonClient, RunExecutor, RunQueue, RunsService],
  exports: [PistonClient, RunQueue, RunsService],
})
export class RunsModule {}
