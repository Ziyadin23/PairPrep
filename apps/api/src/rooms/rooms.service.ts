import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  colorFor,
  type CreateRoomInput,
  type CreateRoomResponse,
  type JoinRoomInput,
  type JoinRoomResponse,
  type RoomInfo,
  TOKEN_TTL_SECONDS,
} from '@pairprep/shared';
import { randomId, safeEqual, sha256Hex, signToken } from '@pairprep/shared/server';
import { AnalyticsService } from '../analytics/analytics.service';
import { PrismaService } from '../common/prisma.service';
import { APP_CONFIG, type AppConfig } from '../config';

const DEFAULT_ROOM_NAME = 'Practice room';

@Injectable()
export class RoomsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly analytics: AnalyticsService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async create(input: CreateRoomInput): Promise<CreateRoomResponse> {
    const hostKey = randomId();
    const room = await this.prisma.room.create({
      data: {
        id: randomId(),
        name: input.name || DEFAULT_ROOM_NAME,
        hostKeyHash: sha256Hex(hostKey),
      },
    });
    await this.analytics.increment('rooms_created');
    return { room: toRoomInfo(room), hostKey };
  }

  async get(id: string): Promise<RoomInfo> {
    const room = await this.prisma.room.findUnique({ where: { id } });
    if (!room) throw new NotFoundException('Room not found');
    return toRoomInfo(room);
  }

  /** Issues a participant token. A correct host key makes the participant the host. */
  async join(id: string, input: JoinRoomInput): Promise<JoinRoomResponse> {
    const room = await this.prisma.room.findUnique({ where: { id } });
    if (!room) throw new NotFoundException('Room not found');

    let role: 'host' | 'guest' = 'guest';
    if (input.hostKey) {
      if (!safeEqual(sha256Hex(input.hostKey), room.hostKeyHash)) {
        throw new ForbiddenException('Invalid host key');
      }
      role = 'host';
    }

    const participantId = randomId();
    const exp = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
    const participant = {
      id: participantId,
      name: input.displayName,
      color: colorFor(participantId),
      role,
    };
    const token = signToken(
      { rid: id, pid: participantId, name: participant.name, color: participant.color, role, exp },
      this.config.TOKEN_SECRET,
    );
    // One session per participant token. The browser reuses its token for
    // reconnects, reloads and extra tabs, so those are not counted again.
    await Promise.all([
      this.analytics.increment('sessions'),
      this.prisma.room
        .update({ where: { id }, data: { lastActiveAt: new Date() } })
        .catch(() => undefined),
    ]);
    return { token, participant, expiresAt: new Date(exp * 1000).toISOString() };
  }
}

function toRoomInfo(room: { id: string; name: string; createdAt: Date }): RoomInfo {
  return { id: room.id, name: room.name, createdAt: room.createdAt.toISOString() };
}
