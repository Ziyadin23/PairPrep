import { Module } from '@nestjs/common';
import { ProblemsModule } from '../problems/problems.module';
import { PistonClient } from './piston.client';
import { RunExecutor } from './run-executor';
import { RunQueue } from './run-queue';
import { RunsController } from './runs.controller';
import { RunsService } from './runs.service';

@Module({
  imports: [ProblemsModule],
  controllers: [RunsController],
  providers: [PistonClient, RunExecutor, RunQueue, RunsService],
  exports: [PistonClient, RunQueue, RunsService],
})
export class RunsModule {}
