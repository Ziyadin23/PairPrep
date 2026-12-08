import type { TokenClaims } from '@pairprep/shared';
import * as awarenessProtocol from 'y-protocols/awareness';
import { WebSocket } from 'ws';
import * as Y from 'yjs';
import type { DocStore } from './persistence.js';
import * as decoding from 'lib0/decoding';
import {
  carriesDocUpdate,
  decodeAwarenessUpdate,
  encodeAwareness,
  encodeAwarenessEntries,
  encodeSyncStep1,
  encodeUpdate,
  handleMessage,
  MESSAGE_AWARENESS,
} from './protocol.js';
import type { Relay } from './relay.js';

/** Transaction origins for changes that did not come from a local client. */
export const ORIGIN_LOAD = Symbol('load');
export const ORIGIN_RELAY = Symbol('relay');
const ORIGIN_DISCONNECT = Symbol('disconnect');

/** Per-connection message budget: a burst of 300, refilled at 150 messages a second. */
const MESSAGE_BURST = 300;
const MESSAGES_PER_SECOND = 150;

interface Connection {
  ws: WebSocket;
  claims: TokenClaims;
  /** Awareness client IDs this connection controls, removed when it closes. */
  clientIds: Set<number>;
  alive: boolean;
  budget: number;
  budgetAt: number;
}

export interface RoomOptions {
  flushIntervalMs: number;
  compactThreshold: number;
  /** Once the room's stored updates reach this size, clients can no longer add to it. */
  maxRoomBytes: number;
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
  private sinceSnapshot = 0;
  private lastTouch = 0;
  private destroyed = false;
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
    this.doc.on('update', this.onDocUpdate);
    this.awareness.on('update', this.onAwarenessUpdate);
    this.ready = this.load(previous);
  }

  get connectionCount(): number {
    return this.conns.size;
  }

  private async load(previous: Promise<unknown>): Promise<void> {
    await previous.catch(() => undefined);
    const { updates, sinceSnapshot } = await this.store.load(this.id);
    this.sinceSnapshot = sinceSnapshot;
    this.storedBytes = updates.reduce((sum, u) => sum + u.length, 0);
    if (updates.length > 0) Y.applyUpdate(this.doc, Y.mergeUpdates(updates), ORIGIN_LOAD);

    await this.relay.join(this.id, {
      onUpdate: (update) => Y.applyUpdate(this.doc, update, ORIGIN_RELAY),
      onAwareness: (update) =>
        awarenessProtocol.applyAwarenessUpdate(this.awareness, update, ORIGIN_RELAY),
      onSyncRequest: (stateVector) => {
        this.relay.publishUpdate(this.id, Y.encodeStateAsUpdate(this.doc, stateVector));
        const clients = [...this.awareness.getStates().keys()];
        if (clients.length > 0) {
          this.relay.publishAwareness(
            this.id,
            awarenessProtocol.encodeAwarenessUpdate(this.awareness, clients),
          );
        }
      },
    });
    // Other instances may hold updates that are not in Postgres yet.
    this.relay.requestSync(this.id, Y.encodeStateVector(this.doc));
  }

  addConnection(ws: WebSocket, claims: TokenClaims): void {
    const conn: Connection = {
      ws,
      claims,
      clientIds: new Set(),
      alive: true,
      budget: MESSAGE_BURST,
      budgetAt: Date.now(),
    };
    this.conns.set(ws, conn);

    ws.binaryType = 'nodebuffer';
    ws.on('message', (data: Buffer) => {
      if (!this.takeBudget(conn)) {
        ws.close(1008, 'Too many messages');
        return;
      }
      this.ready.then(
        () => this.receive(conn, new Uint8Array(data)),
        () => undefined,
      );
    });
    ws.on('pong', () => {
      conn.alive = true;
    });
    ws.on('close', () => this.removeConnection(ws));
    ws.on('error', () => ws.terminate());

    this.ready.then(
      () => {
        this.send(ws, encodeSyncStep1(this.doc));
        const clients = [...this.awareness.getStates().keys()];
        if (clients.length > 0) this.send(ws, encodeAwareness(this.awareness, clients));
      },
      () => ws.close(1011, 'Room unavailable'),
    );
  }

  /** Called every heartbeat interval: drops connections that missed the last ping. */
  heartbeat(): void {
    for (const conn of this.conns.values()) {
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

  async destroy(): Promise<void> {
    await this.flush();
    this.destroyed = true;
    for (const conn of this.conns.values()) conn.ws.close(1001, 'Room closing');
    this.conns.clear();
    this.doc.off('update', this.onDocUpdate);
    this.awareness.off('update', this.onAwarenessUpdate);
    this.awareness.destroy();
    this.doc.destroy();
    await this.relay.leave(this.id);
  }

  private receive(conn: Connection, data: Uint8Array): void {
    if (this.destroyed) return;
    // A message can be processed just after its socket closed. Its document
    // changes still count, but stale presence from a closed client must not return.
    if (!this.conns.has(conn.ws) && data[0] === MESSAGE_AWARENESS) return;
    if (carriesDocUpdate(data) && this.storedBytes >= this.options.maxRoomBytes) {
      // A size cap, so one client cannot grow a room (and its stored history) without limit.
      if (!this.fullLogged) {
        this.options.log(`room ${this.id}: size limit reached, ignoring further edits`);
        this.fullLogged = true;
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
   * may only change awareness states it owns (or new ones), and the `user`
   * shown to others always comes from its token, not from the client. So no
   * one can appear as someone else, claim the host role, or remove others.
   */
  private receiveAwareness(conn: Connection, data: Uint8Array): void {
    const decoder = decoding.createDecoder(data);
    decoding.readVarUint(decoder); // message type
    const entries = decodeAwarenessUpdate(decoding.readVarUint8Array(decoder));
    const { pid, name, color, role } = conn.claims;
    const allowed = entries
      .filter((e) => this.mayWriteAwareness(conn, e.clientId))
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

  private mayWriteAwareness(conn: Connection, clientId: number): boolean {
    if (conn.clientIds.has(clientId)) return true;
    for (const other of this.conns.values()) {
      if (!other.clientIds.has(clientId)) continue;
      // The same participant on a new socket (a reconnect whose old socket has
      // not closed yet) takes its state over; anyone else is refused.
      if (other.claims.pid !== conn.claims.pid) return false;
      other.clientIds.delete(clientId);
      conn.clientIds.add(clientId);
      return true;
    }
    // A state nobody here owns is a client on another instance: hands off.
    return !this.awareness.getStates().has(clientId);
  }

  private removeConnection(ws: WebSocket): void {
    const conn = this.conns.get(ws);
    if (!conn) return;
    this.conns.delete(ws);
    if (conn.clientIds.size > 0) {
      awarenessProtocol.removeAwarenessStates(
        this.awareness,
        [...conn.clientIds],
        ORIGIN_DISCONNECT,
      );
    }
    if (this.conns.size === 0) {
      void this.flush();
      this.options.onEmpty(this);
    }
  }

  private onDocUpdate = (update: Uint8Array, origin: unknown): void => {
    const message = encodeUpdate(update);
    for (const conn of this.conns.values()) this.send(conn.ws, message);

    // Store and relay only what a local client wrote. Loaded updates are already
    // stored, and relayed ones were stored by the instance that received them.
    if (origin instanceof WebSocket) {
      this.storedBytes += update.length;
      this.pending.push(update);
      this.scheduleFlush();
      this.relay.publishUpdate(this.id, update);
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
    for (const c of this.conns.values()) this.send(c.ws, message);

    if (conn || origin === ORIGIN_DISCONNECT) {
      this.relay.publishAwareness(
        this.id,
        awarenessProtocol.encodeAwarenessUpdate(this.awareness, changed),
      );
    }
  };

  private scheduleFlush(): void {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, this.options.flushIntervalMs);
  }

  private async writePending(): Promise<void> {
    if (this.pending.length === 0) return;
    const merged = Y.mergeUpdates(this.pending);
    this.pending = [];
    try {
      await this.store.append(this.id, merged);
    } catch (err) {
      // Keep the update and try again; clients also still hold it.
      this.options.log(`room ${this.id}: could not store update, retrying: ${String(err)}`);
      this.pending.unshift(merged);
      this.scheduleFlush();
      return;
    }
    this.sinceSnapshot++;
    try {
      if (Date.now() - this.lastTouch > 60_000) {
        this.lastTouch = Date.now();
        await this.store.touch(this.id);
      }
      if (this.sinceSnapshot >= this.options.compactThreshold) {
        await this.store.compact(this.id);
        this.sinceSnapshot = 0;
      }
    } catch (err) {
      this.options.log(`room ${this.id}: maintenance failed: ${String(err)}`);
    }
  }

  private takeBudget(conn: Connection): boolean {
    const now = Date.now();
    conn.budget = Math.min(
      MESSAGE_BURST,
      conn.budget + ((now - conn.budgetAt) / 1000) * MESSAGES_PER_SECOND,
    );
    conn.budgetAt = now;
    if (conn.budget < 1) return false;
    conn.budget -= 1;
    return true;
  }

  private send(ws: WebSocket, message: Uint8Array): void {
    if (ws.readyState !== WebSocket.OPEN) return;
    ws.send(message, (err) => {
      if (err) ws.terminate();
    });
  }
}
