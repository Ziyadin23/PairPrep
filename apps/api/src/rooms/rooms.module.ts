import { Module } from '@nestjs/common';
import { HistoryController } from './history.controller';
import { NotesController } from './notes.controller';
import { RetentionService } from './retention.service';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';

@Module({
  controllers: [RoomsController, NotesController, HistoryController],
  providers: [RoomsService, RetentionService],
  exports: [RoomsService, RetentionService],
})
export class RoomsModule {}
