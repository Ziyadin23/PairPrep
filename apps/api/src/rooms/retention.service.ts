import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { APP_CONFIG, type AppConfig } from '../config';

const PRUNE_EVERY_MS = 60 * 60 * 1000;
const BATCH_SIZE = 200;

/**
 * Deletes inactive rooms (and their cascaded updates, snapshots, runs, and notes)
 * older than `ROOM_RETENTION_DAYS`. Disabled when `ROOM_RETENTION_DAYS === 0`.
 */
@Injectable()
export class RetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RetentionService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  onModuleInit(): void {
    if (this.config.ROOM_RETENTION_DAYS <= 0 || this.config.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.prune(), PRUNE_EVERY_MS);
    this.timer.unref();
    void this.prune();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async prune(days = this.config.ROOM_RETENTION_DAYS): Promise<number> {
    if (days <= 0) return 0;
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    let totalDeleted = 0;
    try {
      while (true) {
        const expired = await this.prisma.room.findMany({
          where: { lastActiveAt: { lt: cutoff } },
          select: { id: true },
          take: BATCH_SIZE,
        });
        if (expired.length === 0) break;
        const { count } = await this.prisma.room.deleteMany({
          where: { id: { in: expired.map((r) => r.id) } },
        });
        totalDeleted += count;
        if (expired.length < BATCH_SIZE) break;
      }
      if (totalDeleted > 0) {
        this.logger.log(`Pruned ${totalDeleted} inactive room(s) older than ${days} day(s)`);
      }
    } catch (err) {
      this.logger.warn(`Room retention prune failed: ${String(err)}`);
    }
    return totalDeleted;
  }
}
