import { Module } from '@nestjs/common';
import { NotesController } from './notes.controller';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';

@Module({
  controllers: [RoomsController, NotesController],
  providers: [RoomsService],
  exports: [RoomsService],
})
export class RoomsModule {}
