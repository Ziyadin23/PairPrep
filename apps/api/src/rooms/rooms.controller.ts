import { Body, Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import {
  type CreateRoomInput,
  createRoomSchema,
  type JoinRoomInput,
  joinRoomSchema,
} from '@pairprep/shared';
import type { Request } from 'express';
import { RoomIdPipe } from '../common/room-id.pipe';
import { ZodPipe } from '../common/zod.pipe';
import { RateLimitService } from '../ratelimit/ratelimit.service';
import { RoomsService } from './rooms.service';

@Controller('rooms')
export class RoomsController {
  constructor(
    private readonly rooms: RoomsService,
    private readonly rateLimit: RateLimitService,
  ) {}

  @Post()
  async create(@Req() req: Request, @Body(new ZodPipe(createRoomSchema)) body: CreateRoomInput) {
    await this.rateLimit.enforce([
      { key: `rooms:create:ip:${req.ip}`, capacity: 10, refillPerSecond: 10 / 60 },
    ]);
    return this.rooms.create(body);
  }

  @Get(':id')
  get(@Param('id', RoomIdPipe) id: string) {
    return this.rooms.get(id);
  }

  @Post(':id/join')
  @HttpCode(200)
  async join(
    @Req() req: Request,
    @Param('id', RoomIdPipe) id: string,
    @Body(new ZodPipe(joinRoomSchema)) body: JoinRoomInput,
  ) {
    await this.rateLimit.enforce([
      { key: `rooms:join:ip:${req.ip}`, capacity: 30, refillPerSecond: 30 / 60 },
    ]);
    return this.rooms.join(id, body);
  }
}
