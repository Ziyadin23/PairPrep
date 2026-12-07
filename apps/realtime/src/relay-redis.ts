import { Redis } from 'ioredis';
import type { Relay, RelayHandlers } from './relay.js';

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

  constructor(url: string, instanceId: string) {
    this.instance = Buffer.from(instanceId);
    if (this.instance.length > 255) throw new Error('Instance id too long');
    this.pub = new Redis(url, { maxRetriesPerRequest: null });
    this.sub = new Redis(url, { maxRetriesPerRequest: null });
    this.sub.on('messageBuffer', (channel: Buffer, message: Buffer) =>
      this.onMessage(channel.toString(), message),
    );
  }

  async join(roomId: string, handlers: RelayHandlers): Promise<void> {
    this.rooms.set(roomId, handlers);
    await this.sub.subscribe(channelFor(roomId));
  }

  async leave(roomId: string): Promise<void> {
    this.rooms.delete(roomId);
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
    await Promise.all([this.pub.quit(), this.sub.quit()].map((p) => p.catch(() => undefined)));
  }

  private publish(roomId: string, kind: number, payload: Uint8Array): void {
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
    const sender = message.subarray(2, 2 + idLength);
    if (sender.equals(this.instance)) return;
    const payload = new Uint8Array(message.subarray(2 + idLength));
    try {
      if (kind === KIND_UPDATE) handlers.onUpdate(payload);
      else if (kind === KIND_AWARENESS) handlers.onAwareness(payload);
      else if (kind === KIND_SYNC_REQUEST) handlers.onSyncRequest(payload);
    } catch (err) {
      console.error(`relay: bad message for room ${roomId}: ${String(err)}`);
    }
  }
}
