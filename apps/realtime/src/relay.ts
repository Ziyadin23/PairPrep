/**
 * Relays document and awareness updates between realtime instances, so clients
 * connected to different instances see each other. The single-instance setup
 * uses `noopRelay`; `RedisRelay` (relay-redis.ts) is used when REDIS_URL is set.
 */
export interface RelayHandlers {
  onUpdate(update: Uint8Array): void;
  onAwareness(update: Uint8Array): void;
  /** Another instance asks for what it is missing; reply with `stateVector` diff. */
  onSyncRequest(stateVector: Uint8Array): void;
  /** Fired after the relay reconnects so loaded rooms can re-sync missed pub/sub messages. */
  onReconnect?: () => void;
}

export interface Relay {
  join(roomId: string, handlers: RelayHandlers): Promise<void>;
  leave(roomId: string): Promise<void>;
  publishUpdate(roomId: string, update: Uint8Array): void;
  publishAwareness(roomId: string, update: Uint8Array): void;
  requestSync(roomId: string, stateVector: Uint8Array): void;
  close(): Promise<void>;
}

export const noopRelay: Relay = {
  join: async () => undefined,
  leave: async () => undefined,
  publishUpdate: () => undefined,
  publishAwareness: () => undefined,
  requestSync: () => undefined,
  close: async () => undefined,
};
