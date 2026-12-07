import type { PrismaClient } from '@pairprep/db';
import * as Y from 'yjs';

export interface LoadedDoc {
  /** Snapshot first (if any), then the log rows after it, in order. */
  updates: Uint8Array[];
  /** Number of log rows after the latest snapshot. */
  sinceSnapshot: number;
}

/**
 * Postgres storage for Yjs documents: an append-only log of updates plus
 * compacted snapshots. The log is never rewritten, because replay reads it.
 */
export class DocStore {
  constructor(private readonly prisma: PrismaClient) {}

  async load(roomId: string): Promise<LoadedDoc> {
    const snapshot = await this.prisma.docSnapshot.findFirst({
      where: { roomId },
      orderBy: { upToId: 'desc' },
    });
    const rows = await this.prisma.docUpdate.findMany({
      where: { roomId, ...(snapshot ? { id: { gt: snapshot.upToId } } : {}) },
      orderBy: { id: 'asc' },
      select: { data: true },
    });
    const updates = rows.map((r) => new Uint8Array(r.data));
    if (snapshot) updates.unshift(new Uint8Array(snapshot.data));
    return { updates, sinceSnapshot: rows.length };
  }

  async append(roomId: string, update: Uint8Array): Promise<void> {
    await this.prisma.docUpdate.create({ data: { roomId, data: Buffer.from(update) } });
  }

  async touch(roomId: string): Promise<void> {
    await this.prisma.room.update({ where: { id: roomId }, data: { lastActiveAt: new Date() } });
  }

  /**
   * Writes a snapshot covering every log row so far. Safe to run concurrently:
   * a duplicate (roomId, upToId) is ignored.
   */
  async compact(roomId: string): Promise<void> {
    const latest = await this.prisma.docSnapshot.findFirst({
      where: { roomId },
      orderBy: { upToId: 'desc' },
      select: { upToId: true, data: true },
    });
    const rows = await this.prisma.docUpdate.findMany({
      where: { roomId, ...(latest ? { id: { gt: latest.upToId } } : {}) },
      orderBy: { id: 'asc' },
      select: { id: true, data: true },
    });
    if (rows.length === 0) return;
    const parts = rows.map((r) => new Uint8Array(r.data));
    if (latest) parts.unshift(new Uint8Array(latest.data));
    await this.prisma.docSnapshot.createMany({
      data: [{ roomId, upToId: rows.at(-1)!.id, data: Buffer.from(Y.mergeUpdates(parts)) }],
      skipDuplicates: true,
    });
  }
}
