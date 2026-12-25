import { Redis } from 'ioredis';
import type { Relay, RelayHandlers } from './relay.js';
import { withTimeout } from './timeout.js';

const KIND_UPDATE = 0;
const KIND_AWARENESS = 1;
const KIND_SYNC_REQUEST = 2;

const channelFor = (roomId: string) => `pairprep:room:${roomId}`;

/**
 * Relays Yjs updates, awareness updates and sync requests between realtime
 * instances over Redis pub/sub. Each message is binary:
 *   [kind: 1 byte][instance id length: 1 byte][instance id][payload]
 * An instance ignores its own messages. Each instance subscribes only to the
 * rooms it currently has loaded.
 */
export class RedisRelay implements Relay {
  private readonly pub: Redis;
  private readonly sub: Redis;
  private readonly rooms = new Map<string, RelayHandlers>();
  private readonly instance: Buffer;
  private readonly log: (message: string) => void;
  private connectedOnce = false;

  constructor(url: string, instanceId: string, log: (message: string) => void = console.error) {
    this.instance = Buffer.from(instanceId);
    this.log = log;
    if (this.instance.length > 255) throw new Error('Instance id too long');
    const retryStrategy = (times: number) => Math.min(times * 200, 2_000);
    // Pub drops publishes while disconnected instead of buffering unbounded payloads in RAM.
    this.pub = new Redis(url, {
      maxRetriesPerRequest: 1,
      connectTimeout: 2_000,
      commandTimeout: 2_000,
      enableOfflineQueue: false,
      retryStrategy,
    });
    this.sub = new Redis(url, {
      maxRetriesPerRequest: null,
      connectTimeout: 2_000,
      retryStrategy,
    });
    this.pub.on('error', (err) => this.log(`relay pub error: ${err.message}`));
    this.sub.on('error', (err) => this.log(`relay sub error: ${err.message}`));
    this.sub.on('ready', () => {
      if (this.connectedOnce) {
        for (const [roomId, handlers] of this.rooms) {
          void this.sub
            .subscribe(channelFor(roomId))
            .then(() => handlers.onReconnect?.())
            .catch(() => undefined);
        }
      }
      this.connectedOnce = true;
    });
    this.sub.on('messageBuffer', (channel: Buffer, message: Buffer) =>
      this.onMessage(channel.toString(), message),
    );
  }

  async join(roomId: string, handlers: RelayHandlers): Promise<void> {
    this.rooms.set(roomId, handlers);
    if (this.sub.status === 'end') return;
    const channel = channelFor(roomId);
    const subscribed = this.sub.subscribe(channel);
    // A subscribe that was given up on may still go through once Redis is back.
    void subscribed.then(
      () => !this.rooms.has(roomId) && this.sub.unsubscribe(channel).catch(() => undefined),
      () => undefined,
    );
    try {
      await withTimeout(subscribed, 3_000);
    } catch (err) {
      // The room will not load, so nothing would ever remove these handlers.
      if (this.rooms.get(roomId) === handlers) this.rooms.delete(roomId);
      throw err;
    }
  }

  async leave(roomId: string): Promise<void> {
    this.rooms.delete(roomId);
    if (this.sub.status !== 'ready') return;
    await this.sub.unsubscribe(channelFor(roomId)).catch(() => undefined);
  }

  publishUpdate(roomId: string, update: Uint8Array): void {
    this.publish(roomId, KIND_UPDATE, update);
  }

  publishAwareness(roomId: string, update: Uint8Array): void {
    this.publish(roomId, KIND_AWARENESS, update);
  }

  requestSync(roomId: string, stateVector: Uint8Array): void {
    this.publish(roomId, KIND_SYNC_REQUEST, stateVector);
  }

  async close(): Promise<void> {
    await Promise.all([this.pub, this.sub].map((c) => c.quit().catch(() => c.disconnect())));
  }

  private publish(roomId: string, kind: number, payload: Uint8Array): void {
    if (this.pub.status !== 'ready') return;
    const header = Buffer.from([kind, this.instance.length]);
    const message = Buffer.concat([header, this.instance, payload]);
    this.pub.publish(channelFor(roomId), message).catch(() => undefined);
  }

  private onMessage(channel: string, message: Buffer): void {
    const roomId = channel.slice(channelFor('').length);
    const handlers = this.rooms.get(roomId);
    if (!handlers || message.length < 2) return;
    const kind = message[0]!;
    const idLength = message[1]!;
    if (2 + idLength > message.length) return;
    const sender = message.subarray(2, 2 + idLength);
    if (sender.equals(this.instance)) return;
    const payload = new Uint8Array(message.subarray(2 + idLength));
    try {
      if (kind === KIND_UPDATE) handlers.onUpdate(payload);
      else if (kind === KIND_AWARENESS) handlers.onAwareness(payload);
      else if (kind === KIND_SYNC_REQUEST) handlers.onSyncRequest(payload);
    } catch (err) {
      this.log(`relay: bad message for room ${roomId}: ${String(err)}`);
    }
  }
}
