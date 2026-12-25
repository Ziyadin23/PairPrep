import type { TokenClaims } from '@pairprep/shared';
import * as awarenessProtocol from 'y-protocols/awareness';
import { WebSocket } from 'ws';
import * as Y from 'yjs';
import { type DocStore, RoomNotFoundError } from './persistence.js';
import * as decoding from 'lib0/decoding';
import {
  carriesDocUpdate,
  CLOSE_NOT_FOUND,
  CLOSE_ROOM_FULL,
  CLOSE_UNAUTHORIZED,
  decodeAwarenessUpdate,
  encodeAwareness,
  encodeAwarenessEntries,
  encodeSyncStep1,
  encodeUpdate,
  handleMessage,
  isSyncStep1,
  MESSAGE_AWARENESS,
} from './protocol.js';
import type { Relay } from './relay.js';
import { withTimeout } from './timeout.js';

/** Transaction origins for changes that did not come from a local client. */
export const ORIGIN_LOAD = Symbol('load');
export const ORIGIN_RELAY = Symbol('relay');
const ORIGIN_DISCONNECT = Symbol('disconnect');

/** Per-connection message budget: a burst of 300, refilled at 150 messages a second. */
const MESSAGE_BURST = 300;
const MESSAGES_PER_SECOND = 150;
/** Per-connection byte budget: burst matches MAX_MESSAGE_BYTES (4 MB), refilled at 1 MB/s. */
const BYTE_BURST = 4 * 1024 * 1024;
const BYTES_PER_SECOND = 1024 * 1024;
/** Maximum awareness client IDs a single WebSocket connection may claim. */
const MAX_OWNED_CLIENT_IDS = 2;
/** Drop slow consumers whose outbound socket buffer exceeds 2 MB. */
const MAX_BUFFERED_BYTES = 2 * 1024 * 1024;
/** Longest wait between attempts to store updates while the database is unavailable. */
const MAX_FLUSH_BACKOFF_MS = 10_000;
/** Wait between attempts while the server is stopping. */
const FINAL_RETRY_MS = 250;

export interface StoreTimeouts {
  /** After this long without an answer, a write counts as failed and is tried again. */
  storeMs: number;
  /** How long a closing room keeps trying to save. Must fit in the container's stop grace period. */
  finalSaveMs: number;
}
const DEFAULT_TIMEOUTS: StoreTimeouts = { storeMs: 10_000, finalSaveMs: 12_000 };

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface Connection {
  ws: WebSocket;
  claims: TokenClaims;
  /** Awareness client IDs this connection controls, removed when it closes. */
  clientIds: Set<number>;
  alive: boolean;
  budget: number;
  byteBudget: number;
  budgetAt: number;
  fullCloseTimer?: NodeJS.Timeout;
}

export interface RoomOptions {
  flushIntervalMs: number;
  compactThreshold: number;
  /** Once the room's stored updates reach this size, clients can no longer add to it. */
  maxRoomBytes: number;
  /** Maximum simultaneous WebSocket connections in this room. */
  maxConnections?: number;
  timeouts?: StoreTimeouts;
  onEmpty: (room: Room) => void;
  log: (message: string) => void;
}

/**
 * One shared document: the Yjs doc, its awareness (presence), the connected
 * clients, and the buffer of updates waiting to be written to Postgres.
 */
export class Room {
  readonly doc = new Y.Doc();
  readonly awareness = new awarenessProtocol.Awareness(this.doc);
  readonly ready: Promise<void>;

  private readonly conns = new Map<WebSocket, Connection>();
  private pending: Uint8Array[] = [];
  private flushTimer: NodeJS.Timeout | null = null;
  private flushChain: Promise<void> = Promise.resolve();
  private maintenanceChain: Promise<void> = Promise.resolve();
  private flushFailures = 0;
  /** True while an update is being written to Postgres. */
  private storing = false;
  private sinceSnapshot = 0;
  private lastTouch = 0;
  private destroyed = false;
  private relayJoined = false;
  private readonly timeouts: StoreTimeouts;
  /** Bytes of document updates stored for this room (loaded plus written since). */
  private storedBytes = 0;
  private fullLogged = false;

  constructor(
    readonly id: string,
    private readonly store: DocStore,
    private readonly relay: Relay,
    private readonly options: RoomOptions,
    /** Resolves when an earlier copy of this room has finished saving. */
    previous: Promise<unknown> = Promise.resolve(),
  ) {
    // The server is not a participant, so it publishes no presence of its own.
    this.awareness.setLocalState(null);
    this.timeouts = options.timeouts ?? DEFAULT_TIMEOUTS;
    this.doc.on('update', this.onDocUpdate);
    this.awareness.on('update', this.onAwarenessUpdate);
    this.ready = this.load(previous);
  }

  get connectionCount(): number {
    return this.conns.size;
  }

  /** True while this process may hold the only server-side copy of some edits. */
  get hasUnsavedUpdates(): boolean {
    return this.storing || this.pending.length > 0;
  }

  get isFull(): boolean {
    return this.storedBytes >= this.options.maxRoomBytes;
  }

  private async load(previous: Promise<unknown>): Promise<void> {
    await previous.catch(() => undefined);
    if (this.destroyed) return;
    const { updates, sinceSnapshot, totalBytes } = await this.store.load(this.id);
    if (this.destroyed) return;
    this.sinceSnapshot = sinceSnapshot;
    this.storedBytes = totalBytes;
    if (updates.length > 0) Y.applyUpdate(this.doc, Y.mergeUpdates(updates), ORIGIN_LOAD);

    await this.relay.join(this.id, {
      onUpdate: (update) => {
        if (this.destroyed) return;
        Y.applyUpdate(this.doc, update, ORIGIN_RELAY);
      },
      onAwareness: (update) => {
        if (this.destroyed) return;
        awarenessProtocol.applyAwarenessUpdate(this.awareness, update, ORIGIN_RELAY);
      },
      onSyncRequest: (stateVector) => {
        if (this.destroyed) return;
        const diff = Y.encodeStateAsUpdate(this.doc, stateVector);
        // Empty Yjs diffs are 2 bytes ([0, 0]); skip publishing no-ops across instances.
        if (diff.length > 2) this.relay.publishUpdate(this.id, diff);
        const clients = [...this.awareness.getStates().keys()];
        if (clients.length > 0) {
          this.relay.publishAwareness(
            this.id,
            awarenessProtocol.encodeAwarenessUpdate(this.awareness, clients),
          );
        }
      },
      onReconnect: () => {
        if (!this.destroyed) this.relay.requestSync(this.id, Y.encodeStateVector(this.doc));
      },
    });
    if (this.destroyed) {
      await this.relay.leave(this.id).catch(() => undefined);
      return;
    }
    this.relayJoined = true;
    // Other instances may hold updates that are not in Postgres yet.
    this.relay.requestSync(this.id, Y.encodeStateVector(this.doc));
  }

  addConnection(ws: WebSocket, claims: TokenClaims): void {
    const maxConns = this.options.maxConnections ?? 50;
    if (this.destroyed) {
      ws.close(1001, 'Room closing');
      return;
    }
    if (this.conns.size >= maxConns) {
      ws.close(1013, 'Room is busy');
      return;
    }
    const conn: Connection = {
      ws,
      claims,
      clientIds: new Set(),
      alive: true,
      budget: MESSAGE_BURST,
      byteBudget: BYTE_BURST,
      budgetAt: Date.now(),
    };
    this.conns.set(ws, conn);

    ws.binaryType = 'nodebuffer';
    ws.on('message', (data: Buffer) => {
      if (!this.takeBudget(conn, data.byteLength)) {
        ws.close(1008, 'Too many messages');
        return;
      }
      const view = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      this.ready.then(
        () => this.receive(conn, view),
        () => undefined,
      );
    });
    ws.on('pong', () => {
      conn.alive = true;
    });
    ws.on('close', () => this.removeConnection(ws));

    this.ready.then(
      () => {
        if (this.destroyed || !this.conns.has(ws)) return;
        if (this.isFull) {
          // Wait briefly for the client's sync step 1 so we can send the full
          // document before closing with 4413; close anyway if it stays silent.
          conn.fullCloseTimer = setTimeout(() => {
            if (ws.readyState === WebSocket.OPEN) ws.close(CLOSE_ROOM_FULL, 'Room is full');
          }, 5_000);
          return;
        }
        this.send(ws, encodeSyncStep1(this.doc));
        const clients = [...this.awareness.getStates().keys()];
        if (clients.length > 0) this.send(ws, encodeAwareness(this.awareness, clients));
      },
      (err) => {
        if (err instanceof RoomNotFoundError) ws.close(CLOSE_NOT_FOUND, 'Unknown room');
        else ws.close(1011, 'Room unavailable');
      },
    );
  }

  /** Called every heartbeat interval: drops dead connections and closes expired tokens. */
  heartbeat(): void {
    const nowSec = Math.floor(Date.now() / 1000);
    for (const conn of this.conns.values()) {
      if (conn.claims.exp <= nowSec) {
        conn.ws.close(CLOSE_UNAUTHORIZED, 'Token expired');
        continue;
      }
      if (!conn.alive) {
        conn.ws.terminate();
        continue;
      }
      conn.alive = false;
      conn.ws.ping();
    }
  }

  /** Writes buffered updates now. Resolves when everything buffered so far is stored. */
  flush(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.flushChain = this.flushChain.then(() => this.writePending());
    return this.flushChain;
  }

  async destroy(closeCode = 1001, closeReason = 'Room closing'): Promise<void> {
    if (this.destroyed) {
      await Promise.all([this.flushChain, this.maintenanceChain]).catch(() => undefined);
      return;
    }
    // Stop accepting new client writes before flushing so shutdown drains cleanly.
    this.destroyed = true;
    for (const conn of this.conns.values()) {
      if (conn.fullCloseTimer) clearTimeout(conn.fullCloseTimer);
      conn.ws.close(closeCode, closeReason);
    }
    this.conns.clear();
    this.doc.off('update', this.onDocUpdate);
    this.awareness.off('update', this.onAwarenessUpdate);
    await this.finalSave();
    this.awareness.destroy();
    this.doc.destroy();
    if (this.relayJoined) {
      this.relayJoined = false;
      await this.relay.leave(this.id);
    }
  }

  /** Stores what is left, trying again for a limited time, then lets maintenance finish. */
  private async finalSave(): Promise<void> {
    const deadline = Date.now() + this.timeouts.finalSaveMs;
    const save = async () => {
      await this.flush();
      while (this.pending.length > 0 && Date.now() < deadline) {
        await sleep(FINAL_RETRY_MS);
        await this.flush();
      }
      await this.maintenanceChain.catch(() => undefined);
    };
    await withTimeout(save(), this.timeouts.finalSaveMs).catch(() => undefined);
    if (this.hasUnsavedUpdates) {
      this.options.log(`room ${this.id}: closed with edits that could not be stored`);
    }
  }

  private receive(conn: Connection, data: Uint8Array): void {
    if (this.destroyed) return;
    // A message can be processed just after its socket closed. Its document
    // changes still count, but stale presence from a closed client must not return.
    if (!this.conns.has(conn.ws) && data[0] === MESSAGE_AWARENESS) return;
    if (this.isFull) {
      if (isSyncStep1(data)) {
        try {
          const reply = handleMessage(data, this.doc, this.awareness, conn.ws);
          if (reply) this.send(conn.ws, reply);
        } catch (err) {
          this.options.log(`room ${this.id}: bad sync step 1 on full room: ${String(err)}`);
        }
        if (conn.fullCloseTimer) clearTimeout(conn.fullCloseTimer);
        if (conn.ws.readyState === WebSocket.OPEN) {
          conn.ws.close(CLOSE_ROOM_FULL, 'Room is full');
        }
        return;
      }
      if (carriesDocUpdate(data)) {
        if (conn.fullCloseTimer) clearTimeout(conn.fullCloseTimer);
        if (conn.ws.readyState === WebSocket.OPEN) {
          conn.ws.close(CLOSE_ROOM_FULL, 'Room is full');
        }
      }
      return;
    }
    try {
      if (data[0] === MESSAGE_AWARENESS) {
        this.receiveAwareness(conn, data);
        return;
      }
      const reply = handleMessage(data, this.doc, this.awareness, conn.ws);
      if (reply) this.send(conn.ws, reply);
    } catch (err) {
      this.options.log(`room ${this.id}: dropping connection after bad message: ${String(err)}`);
      conn.ws.close(1003, 'Bad message');
    }
  }

  /**
   * Applies a client's presence update after making it honest: a connection
   * may only change awareness states it owns (or new ones up to MAX_OWNED_CLIENT_IDS),
   * and the `user` shown to others always comes from its token, not from the client.
   */
  private receiveAwareness(conn: Connection, data: Uint8Array): void {
    const decoder = decoding.createDecoder(data);
    decoding.readVarUint(decoder); // message type
    const entries = decodeAwarenessUpdate(decoding.readVarUint8Array(decoder));
    const { pid, name, color, role } = conn.claims;
    const allowed = entries
      .filter((e) => this.mayWriteAwareness(conn, e.clientId, e.clock))
      .map((e) => ({
        ...e,
        state: e.state && { ...e.state, user: { id: pid, name, color, role } },
      }));
    if (allowed.length === 0) return;
    awarenessProtocol.applyAwarenessUpdate(
      this.awareness,
      encodeAwarenessEntries(allowed),
      conn.ws,
    );
  }

  private mayWriteAwareness(conn: Connection, clientId: number, clock: number): boolean {
    if (conn.clientIds.has(clientId)) return true;
    const meta = this.awareness.meta.get(clientId);
    // Do not transfer ownership on a stale awareness clock.
    if (meta && clock <= meta.clock) return false;

    for (const other of this.conns.values()) {
      if (!other.clientIds.has(clientId)) continue;
      // The same participant on a new socket (a reconnect whose old socket has
      // not closed yet) takes its state over; anyone else is refused.
      if (other.claims.pid !== conn.claims.pid) return false;
      other.clientIds.delete(clientId);
      conn.clientIds.add(clientId);
      return true;
    }

    const existing = this.awareness.getStates().get(clientId) as
      { user?: { id?: string } } | undefined;
    if (existing) {
      // Allow the same participant to reclaim their own clientId when reconnecting
      // to a different realtime instance before the old socket times out.
      if (existing.user?.id !== conn.claims.pid) return false;
      if (conn.clientIds.size >= MAX_OWNED_CLIENT_IDS) return false;
      conn.clientIds.add(clientId);
      return true;
    }

    if (conn.clientIds.size >= MAX_OWNED_CLIENT_IDS) return false;
    return true;
  }

  private removeConnection(ws: WebSocket): void {
    const conn = this.conns.get(ws);
    if (!conn) return;
    if (conn.fullCloseTimer) clearTimeout(conn.fullCloseTimer);
    this.conns.delete(ws);
    if (conn.clientIds.size > 0) {
      awarenessProtocol.removeAwarenessStates(
        this.awareness,
        [...conn.clientIds],
        ORIGIN_DISCONNECT,
      );
    }
    if (this.conns.size === 0 && !this.destroyed) {
      void this.flush();
      this.options.onEmpty(this);
    }
  }

  private onDocUpdate = (update: Uint8Array, origin: unknown): void => {
    const wasFull = this.isFull;
    const message = encodeUpdate(update);
    for (const conn of this.conns.values()) {
      // Do not echo a client's own update back to it.
      if (conn.ws === origin) continue;
      this.send(conn.ws, message);
    }

    // Store and relay only what a local client wrote. Loaded updates are already
    // stored, and relayed ones were stored by the instance that received them.
    if (origin instanceof WebSocket) {
      this.storedBytes += update.length;
      this.pending.push(update);
      this.scheduleFlush();
      this.relay.publishUpdate(this.id, update);
    } else if (origin === ORIGIN_RELAY) {
      this.storedBytes += update.length;
    }

    if (!wasFull && this.isFull) {
      if (!this.fullLogged) {
        this.options.log(`room ${this.id}: size limit reached, closing connections with 4413`);
        this.fullLogged = true;
      }
      void this.flush();
      for (const conn of this.conns.values()) {
        if (conn.ws.readyState === WebSocket.OPEN) {
          conn.ws.close(CLOSE_ROOM_FULL, 'Room is full');
        }
      }
    }
  };

  private onAwarenessUpdate = (
    { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ): void => {
    const conn = origin instanceof WebSocket ? this.conns.get(origin) : undefined;
    if (conn) {
      for (const id of added) conn.clientIds.add(id);
      for (const id of removed) conn.clientIds.delete(id);
    }
    const changed = [...added, ...updated, ...removed];
    const message = encodeAwareness(this.awareness, changed);
    for (const c of this.conns.values()) {
      if (c.ws === origin) continue;
      this.send(c.ws, message);
    }

    if (conn || origin === ORIGIN_DISCONNECT) {
      this.relay.publishAwareness(
        this.id,
        awarenessProtocol.encodeAwarenessUpdate(this.awareness, changed),
      );
    }
  };

  private scheduleFlush(delayMs = this.options.flushIntervalMs): void {
    // While a write is running, its outcome decides when the next one starts.
    if (this.flushTimer || this.storing || this.destroyed) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, delayMs);
  }

  private async writePending(): Promise<void> {
    if (this.pending.length === 0) return;
    const merged = this.pending.length === 1 ? this.pending[0]! : Y.mergeUpdates(this.pending);
    this.pending = [];
    this.storing = true;
    let failure: unknown;
    try {
      // If the write succeeds after all, the update is stored twice, which is harmless.
      await withTimeout(this.store.append(this.id, merged), this.timeouts.storeMs);
    } catch (err) {
      failure = err ?? new Error('unknown error');
    }
    this.storing = false;
    if (failure) {
      this.onStoreFailed(merged, failure);
      return;
    }
    this.flushFailures = 0;
    if (this.pending.length > 0) this.scheduleFlush();
    this.sinceSnapshot++;
    const needTouch = Date.now() - this.lastTouch > 60_000;
    const needCompact = this.sinceSnapshot >= this.options.compactThreshold;
    if (needTouch) this.lastTouch = Date.now();
    if (needCompact) this.sinceSnapshot = 0;
    if (needTouch || needCompact) {
      // Run touch and compaction off the hot flush path.
      this.maintenanceChain = this.maintenanceChain.then(async () => {
        try {
          if (needTouch) await this.store.touch(this.id);
          if (needCompact) await this.store.compact(this.id);
        } catch (err) {
          this.options.log(`room ${this.id}: maintenance failed: ${String(err)}`);
        }
      });
    }
  }

  private onStoreFailed(update: Uint8Array, err: unknown): void {
    // P2003: the room was deleted, so there is nowhere left to store the update.
    if ((err as { code?: string }).code === 'P2003') {
      this.options.log(`room ${this.id}: dropping unsaved update: ${String(err)}`);
      return;
    }
    // Never give up on it: later rows build on this update, so a gap in the log would
    // make everything after it unreadable. Pending updates are merged on each attempt
    // and count towards the room's size limit, which bounds the memory they use.
    this.pending.unshift(update);
    if (this.destroyed) return; // finalSave tries again
    this.flushFailures++;
    const backoff = Math.min(
      this.options.flushIntervalMs * 2 ** this.flushFailures,
      MAX_FLUSH_BACKOFF_MS,
    );
    this.options.log(
      `room ${this.id}: could not store update, retrying in ${backoff}ms: ${String(err)}`,
    );
    this.scheduleFlush(backoff);
  }

  private takeBudget(conn: Connection, bytes: number): boolean {
    const now = Date.now();
    const elapsedSec = Math.max(0, (now - conn.budgetAt) / 1000);
    conn.budget = Math.min(MESSAGE_BURST, conn.budget + elapsedSec * MESSAGES_PER_SECOND);
    conn.byteBudget = Math.min(BYTE_BURST, conn.byteBudget + elapsedSec * BYTES_PER_SECOND);
    conn.budgetAt = now;
    if (conn.budget < 1 || conn.byteBudget < bytes) return false;
    conn.budget -= 1;
    conn.byteBudget -= bytes;
    return true;
  }

  private send(ws: WebSocket, message: Uint8Array): void {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > MAX_BUFFERED_BYTES) {
      this.options.log(
        `room ${this.id}: terminating slow consumer (buffered ${ws.bufferedAmount} B)`,
      );
      ws.terminate();
      return;
    }
    ws.send(message, (err) => {
      if (err) ws.terminate();
    });
  }
}
