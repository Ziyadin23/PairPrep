import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { type HistoryPage, historyQuerySchema } from '@pairprep/shared';
import type { z } from 'zod';
import { PrismaService } from '../common/prisma.service';
import { RoomIdPipe } from '../common/room-id.pipe';
import { ZodPipe } from '../common/zod.pipe';

/**
 * The room's append-only update log, in pages, for the replay page. Like the
 * room itself, it is readable by anyone who has the (unguessable) room link.
 */
@Controller('rooms/:id/history')
export class HistoryController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async page(
    @Param('id', RoomIdPipe) roomId: string,
    @Query(new ZodPipe(historyQuerySchema)) query: z.infer<typeof historyQuerySchema>,
  ): Promise<HistoryPage> {
    const room = await this.prisma.room.findUnique({ where: { id: roomId }, select: { id: true } });
    if (!room) throw new NotFoundException('Room not found');

    const rows = await this.prisma.docUpdate.findMany({
      where: { roomId, ...(query.after ? { id: { gt: BigInt(query.after) } } : {}) },
      orderBy: { id: 'asc' },
      take: query.limit + 1,
      select: { id: true, data: true, createdAt: true },
    });
    const more = rows.length > query.limit;
    const entries = rows.slice(0, query.limit).map((r) => ({
      id: r.id.toString(),
      ts: r.createdAt.getTime(),
      update: Buffer.from(r.data).toString('base64'),
    }));
    return { entries, next: more ? entries.at(-1)!.id : null };
  }
}
