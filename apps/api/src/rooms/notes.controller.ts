import { Body, Controller, Get, NotFoundException, Param, Put, UseGuards } from '@nestjs/common';
import { type NotesInput, notesSchema, type TokenClaims } from '@pairprep/shared';
import { CurrentParticipant, HostGuard } from '../common/participant.guard';
import { PrismaService } from '../common/prisma.service';
import { RoomIdPipe } from '../common/room-id.pipe';
import { ZodPipe } from '../common/zod.pipe';
import { RateLimitService } from '../ratelimit/ratelimit.service';

/** The interviewer's private notes. Only the host can read or write them. */
@Controller('rooms/:id/notes')
@UseGuards(HostGuard)
export class NotesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rateLimit: RateLimitService,
  ) {}

  @Get()
  async get(@Param('id', RoomIdPipe) roomId: string, @CurrentParticipant() claims: TokenClaims) {
    await this.rateLimit.enforce([
      { key: `rooms:notes:participant:${claims.pid}`, capacity: 60, refillPerSecond: 60 / 60 },
    ]);
    const room = await this.prisma.room.findUnique({ where: { id: roomId }, select: { id: true } });
    if (!room) throw new NotFoundException('Room not found');
    const note = await this.prisma.hostNote.findUnique({ where: { roomId } });
    return { content: note?.content ?? '', updatedAt: note?.updatedAt.toISOString() ?? null };
  }

  @Put()
  async save(
    @Param('id', RoomIdPipe) roomId: string,
    @CurrentParticipant() claims: TokenClaims,
    @Body(new ZodPipe(notesSchema)) body: NotesInput,
  ) {
    await this.rateLimit.enforce([
      { key: `rooms:notes:participant:${claims.pid}`, capacity: 60, refillPerSecond: 60 / 60 },
    ]);
    const room = await this.prisma.room.findUnique({ where: { id: roomId }, select: { id: true } });
    if (!room) throw new NotFoundException('Room not found');
    const [note] = await Promise.all([
      this.prisma.hostNote.upsert({
        where: { roomId },
        create: { roomId, content: body.content },
        update: { content: body.content },
      }),
      this.prisma.room
        .update({ where: { id: roomId }, data: { lastActiveAt: new Date() } })
        .catch(() => undefined),
    ]);
    return { content: note.content, updatedAt: note.updatedAt.toISOString() };
  }
}
