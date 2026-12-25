import { type DocStore, RoomNotFoundError } from './persistence.js';
import { CLOSE_NOT_FOUND } from './protocol.js';
import type { Relay } from './relay.js';
import { Room, type StoreTimeouts } from './room.js';

/** How often an empty room is checked again while its last edits are still being stored. */
const UNSAVED_RECHECK_MS = 1_000;

export interface RegistryOptions {
  flushIntervalMs: number;
  compactThreshold: number;
  maxRoomBytes: number;
  maxRoomConnections?: number;
  roomIdleMs: number;
  timeouts?: StoreTimeouts;
  log: (message: string) => void;
}

/**
 * Keeps one Room per room ID in memory while it has clients (plus a short idle
 * period), and makes sure a room is fully saved before it is loaded again.
 */
export class RoomRegistry {
  private readonly rooms = new Map<string, Room>();
  private readonly closing = new Map<string, Promise<void>>();
  private readonly idleTimers = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly store: DocStore,
    private readonly relay: Relay,
    private readonly options: RegistryOptions,
  ) {}

  get(roomId: string): Room {
    const existing = this.rooms.get(roomId);
    if (existing) {
      this.cancelIdle(roomId);
      return existing;
    }
    const room = new Room(
      roomId,
      this.store,
      this.relay,
      {
        flushIntervalMs: this.options.flushIntervalMs,
        compactThreshold: this.options.compactThreshold,
        maxRoomBytes: this.options.maxRoomBytes,
        maxConnections: this.options.maxRoomConnections,
        timeouts: this.options.timeouts,
        onEmpty: (r) => this.scheduleUnload(r),
        log: this.options.log,
      },
      this.closing.get(roomId),
    );
    this.rooms.set(roomId, room);
    room.ready.catch((err) => {
      this.options.log(`room ${roomId}: failed to load: ${String(err)}`);
      if (this.rooms.get(roomId) === room) this.rooms.delete(roomId);
      const code = err instanceof RoomNotFoundError ? CLOSE_NOT_FOUND : 1011;
      const reason = err instanceof RoomNotFoundError ? 'Unknown room' : 'Room unavailable';
      void room.destroy(code, reason).catch(() => undefined);
    });
    return room;
  }

  forEach(fn: (room: Room) => void): void {
    this.rooms.forEach(fn);
  }

  stats(): { rooms: number; connections: number } {
    let connections = 0;
    this.rooms.forEach((r) => (connections += r.connectionCount));
    return { rooms: this.rooms.size, connections };
  }

  /** Saves and unloads every room. */
  async closeAll(): Promise<void> {
    for (const room of [...this.rooms.values()]) this.unload(room, true);
    await Promise.all(this.closing.values());
  }

  private scheduleUnload(room: Room, delayMs = this.options.roomIdleMs): void {
    this.cancelIdle(room.id);
    this.idleTimers.set(
      room.id,
      setTimeout(() => this.unload(room), delayMs),
    );
  }

  private cancelIdle(roomId: string): void {
    const timer = this.idleTimers.get(roomId);
    if (timer) clearTimeout(timer);
    this.idleTimers.delete(roomId);
  }

  private unload(room: Room, force = false): void {
    this.cancelIdle(room.id);
    if (!force && room.connectionCount > 0) return;
    if (this.rooms.get(room.id) !== room) return;
    if (!force && room.hasUnsavedUpdates) {
      // The database is slow or down. The room keeps retrying; unload it after that.
      this.scheduleUnload(room, Math.max(this.options.roomIdleMs, UNSAVED_RECHECK_MS));
      return;
    }
    this.rooms.delete(room.id);
    const done: Promise<void> = room
      .destroy()
      .catch((err) => this.options.log(`room ${room.id}: error while closing: ${String(err)}`))
      .finally(() => {
        if (this.closing.get(room.id) === done) this.closing.delete(room.id);
      });
    this.closing.set(room.id, done);
  }
}
