import { Controller, Get, NotFoundException, Param, Query, Req, Res } from '@nestjs/common';
import { type HistoryPage, historyQuerySchema } from '@pairprep/shared';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { normalizeClientIp } from '../common/ip';
import { PrismaService } from '../common/prisma.service';
import { RoomIdPipe } from '../common/room-id.pipe';
import { ZodPipe } from '../common/zod.pipe';
import { RateLimitService } from '../ratelimit/ratelimit.service';

/**
 * The room's append-only update log, in pages, for the replay page. Like the
 * room itself, it is readable by anyone who has the (unguessable) room link.
 */
@Controller('rooms/:id/history')
export class HistoryController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rateLimit: RateLimitService,
  ) {}

  @Get()
  async page(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Param('id', RoomIdPipe) roomId: string,
    @Query(new ZodPipe(historyQuerySchema)) query: z.infer<typeof historyQuerySchema>,
  ): Promise<HistoryPage> {
    const ip = normalizeClientIp(req.ip);
    await this.rateLimit.enforce([
      { key: `rooms:history:ip:${ip}`, capacity: 60, refillPerSecond: 60 / 60 },
    ]);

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
    const next = more ? entries.at(-1)!.id : null;
    if (next !== null) {
      // Completed append-only history pages never change.
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else {
      res.setHeader('Cache-Control', 'no-store');
    }
    return { entries, next };
  }
}
