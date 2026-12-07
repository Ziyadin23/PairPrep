import { Module } from '@nestjs/common';
import { HistoryController } from './history.controller';
import { NotesController } from './notes.controller';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';

@Module({
  controllers: [RoomsController, NotesController, HistoryController],
  providers: [RoomsService],
  exports: [RoomsService],
})
export class RoomsModule {}
