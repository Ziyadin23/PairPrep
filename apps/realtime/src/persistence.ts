import type { PrismaClient } from '@pairprep/db';
import * as Y from 'yjs';

export class RoomNotFoundError extends Error {
  constructor(roomId: string) {
    super(`Room ${roomId} does not exist`);
    this.name = 'RoomNotFoundError';
  }
}

export interface LoadedDoc {
  /** Snapshot first (if any), then the log rows after it, in order. */
  updates: Uint8Array[];
  /** Number of log rows after the latest snapshot. */
  sinceSnapshot: number;
  /** Total stored bytes across all append-only doc_updates rows for this room. */
  totalBytes: number;
}

/**
 * Postgres storage for Yjs documents: an append-only log of updates plus
 * compacted snapshots. The log is never rewritten, because replay reads it.
 */
export class DocStore {
  constructor(private readonly prisma: PrismaClient) {}

  async load(roomId: string): Promise<LoadedDoc> {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      select: { id: true },
    });
    if (!room) throw new RoomNotFoundError(roomId);

    const [snapshot, sizeRows] = await Promise.all([
      this.prisma.docSnapshot.findFirst({
        where: { roomId },
        orderBy: { upToId: 'desc' },
      }),
      this.prisma.$queryRaw<[{ total: bigint }]>`
        SELECT COALESCE(SUM(octet_length(data)), 0)::bigint AS total
        FROM doc_updates
        WHERE room_id = ${roomId}
      `,
    ]);
    const rows = await this.prisma.docUpdate.findMany({
      where: { roomId, ...(snapshot ? { id: { gt: snapshot.upToId } } : {}) },
      orderBy: { id: 'asc' },
      select: { data: true },
    });
    const updates = rows.map((r) => new Uint8Array(r.data));
    if (snapshot) updates.unshift(new Uint8Array(snapshot.data));
    return {
      updates,
      sinceSnapshot: rows.length,
      totalBytes: Number(sizeRows[0]?.total ?? 0n),
    };
  }

  async append(roomId: string, update: Uint8Array): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // Serialize appends and compaction per room so BIGSERIAL IDs never commit
      // out of order across a snapshot boundary.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${roomId}))`;
      await tx.docUpdate.create({ data: { roomId, data: Buffer.from(update) } });
    });
  }

  async touch(roomId: string): Promise<void> {
    await this.prisma.room.update({ where: { id: roomId }, data: { lastActiveAt: new Date() } });
  }

  /**
   * Writes a snapshot covering every log row so far and prunes superseded
   * snapshots for this room. Serialized per room via advisory lock.
   */
  async compact(roomId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${roomId}))`;
      const latest = await tx.docSnapshot.findFirst({
        where: { roomId },
        orderBy: { upToId: 'desc' },
        select: { upToId: true, data: true },
      });
      const rows = await tx.docUpdate.findMany({
        where: { roomId, ...(latest ? { id: { gt: latest.upToId } } : {}) },
        orderBy: { id: 'asc' },
        select: { id: true, data: true },
      });
      if (rows.length === 0) return;
      const parts = rows.map((r) => new Uint8Array(r.data));
      if (latest) parts.unshift(new Uint8Array(latest.data));
      const newUpToId = rows.at(-1)!.id;
      await tx.docSnapshot.createMany({
        data: [{ roomId, upToId: newUpToId, data: Buffer.from(Y.mergeUpdates(parts)) }],
        skipDuplicates: true,
      });
      await tx.docSnapshot.deleteMany({
        where: { roomId, upToId: { lt: newUpToId } },
      });
    });
  }
}
