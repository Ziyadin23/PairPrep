import { Body, Controller, Get, HttpCode, Inject, Param, Post, Req } from '@nestjs/common';
import {
  type CreateRoomInput,
  createRoomSchema,
  type JoinRoomInput,
  joinRoomSchema,
} from '@pairprep/shared';
import type { Request } from 'express';
import { normalizeClientIp } from '../common/ip';
import { RoomIdPipe } from '../common/room-id.pipe';
import { APP_CONFIG, type AppConfig } from '../config';
import { ZodPipe } from '../common/zod.pipe';
import { RateLimitService } from '../ratelimit/ratelimit.service';
import { RoomsService } from './rooms.service';

@Controller('rooms')
export class RoomsController {
  constructor(
    private readonly rooms: RoomsService,
    private readonly rateLimit: RateLimitService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Post()
  async create(@Req() req: Request, @Body(new ZodPipe(createRoomSchema)) body: CreateRoomInput) {
    const perMinute = this.config.ROOMS_PER_MINUTE;
    const ip = normalizeClientIp(req.ip);
    await this.rateLimit.enforce([
      { key: `rooms:create:ip:${ip}`, capacity: perMinute, refillPerSecond: perMinute / 60 },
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
    const ip = normalizeClientIp(req.ip);
    const joinsPerMinute = Math.max(30, this.config.ROOMS_PER_MINUTE * 3);
    await this.rateLimit.enforce([
      {
        key: `rooms:join:ip:${ip}`,
        capacity: joinsPerMinute,
        refillPerSecond: joinsPerMinute / 60,
      },
    ]);
    return this.rooms.join(id, body);
  }
}
