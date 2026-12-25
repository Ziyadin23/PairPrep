import { createPrismaClient, type PrismaClient } from '@pairprep/db';
import { randomId, signToken } from '@pairprep/shared/server';
import { WebSocket } from 'ws';
import { WebsocketProvider } from 'y-websocket';
import * as Y from 'yjs';
import type { RealtimeConfig } from '../src/config.js';
import type { Relay } from '../src/relay.js';
import type { StoreTimeouts } from '../src/room.js';
import { type RealtimeServer, startRealtimeServer } from '../src/server.js';

export const SECRET = 'realtime-test-secret-0123456789';

type ServerConfig = Parameters<typeof startRealtimeServer>[0]['config'];

export interface TestServer {
  server: RealtimeServer;
  url: string;
}

export function createPrisma(): PrismaClient {
  return createPrismaClient(process.env.DATABASE_URL);
}

export async function startServer(
  prisma: PrismaClient,
  overrides: Partial<ServerConfig> & { relay?: Relay; timeouts?: StoreTimeouts } = {},
): Promise<TestServer> {
  const { relay, timeouts, ...config } = overrides;
  const server = await startRealtimeServer({
    config: {
      REALTIME_PORT: 0,
      TOKEN_SECRET: SECRET,
      FLUSH_INTERVAL_MS: 20,
      COMPACT_THRESHOLD: 200,
      ROOM_IDLE_MS: 50,
      INSTANCE_ID: 'test',
      ...config,
    } satisfies Partial<RealtimeConfig>,
    prisma,
    relay,
    timeouts,
    log: () => undefined,
  });
  return { server, url: `ws://localhost:${server.port}/rooms` };
}

export async function resetDb(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE rooms, doc_updates, doc_snapshots, code_runs, host_notes, daily_metrics CASCADE',
  );
}

export async function createRoom(prisma: PrismaClient): Promise<string> {
  const id = randomId();
  await prisma.room.create({ data: { id, name: 'Test room', hostKeyHash: '0'.repeat(64) } });
  return id;
}

export function tokenFor(
  roomId: string,
  name = 'Ada',
  expInSeconds = 3600,
  extra: { pid?: string; role?: 'host' | 'guest' } = {},
): string {
  return signToken(
    {
      rid: roomId,
      pid: extra.pid ?? randomId(),
      name,
      color: '#2457d6',
      role: extra.role ?? 'guest',
      exp: Math.floor(Date.now() / 1000) + expInSeconds,
    },
    SECRET,
  );
}

export interface TestClient {
  doc: Y.Doc;
  text: Y.Text;
  provider: WebsocketProvider;
  destroy(): void;
}

export function connect(url: string, roomId: string, token = tokenFor(roomId)): TestClient {
  const doc = new Y.Doc();
  const provider = new WebsocketProvider(url, roomId, doc, {
    params: { token },
    // Node has BroadcastChannel; disable it so clients only sync through the server.
    disableBc: true,
    WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket,
    resyncInterval: -1,
  });
  return {
    doc,
    text: doc.getText('code'),
    provider,
    destroy: () => {
      provider.destroy();
      doc.destroy();
    },
  };
}

export async function waitFor(
  check: () => boolean | Promise<boolean>,
  timeoutMs = 5000,
): Promise<void> {
  const start = Date.now();
  while (!(await check())) {
    if (Date.now() - start > timeoutMs) throw new Error('Timed out waiting for condition');
    await new Promise((r) => setTimeout(r, 10));
  }
}

export const synced = (client: TestClient) => waitFor(() => client.provider.synced);
