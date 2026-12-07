import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { type NotesInput, notesSchema } from '@pairprep/shared';
import { HostGuard } from '../common/participant.guard';
import { PrismaService } from '../common/prisma.service';
import { RoomIdPipe } from '../common/room-id.pipe';
import { ZodPipe } from '../common/zod.pipe';

/** The interviewer's private notes. Only the host can read or write them. */
@Controller('rooms/:id/notes')
@UseGuards(HostGuard)
export class NotesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@Param('id', RoomIdPipe) roomId: string) {
    const note = await this.prisma.hostNote.findUnique({ where: { roomId } });
    return { content: note?.content ?? '', updatedAt: note?.updatedAt.toISOString() ?? null };
  }

  @Put()
  async save(
    @Param('id', RoomIdPipe) roomId: string,
    @Body(new ZodPipe(notesSchema)) body: NotesInput,
  ) {
    const note = await this.prisma.hostNote.upsert({
      where: { roomId },
      create: { roomId, content: body.content },
      update: { content: body.content },
    });
    return { content: note.content, updatedAt: note.updatedAt.toISOString() };
  }
}
