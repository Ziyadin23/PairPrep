import http from 'node:http';
import type { PrismaClient } from '@pairprep/db';
import { isRoomId } from '@pairprep/shared';
import { verifyToken } from '@pairprep/shared/server';
import { type WebSocket, WebSocketServer } from 'ws';
import type { RealtimeConfig } from './config.js';
import { DocStore } from './persistence.js';
import { CLOSE_NOT_FOUND, CLOSE_ROOM_FULL, CLOSE_UNAUTHORIZED } from './protocol.js';
import { RoomRegistry } from './registry.js';
import { noopRelay, type Relay } from './relay.js';
import type { StoreTimeouts } from './room.js';

export { CLOSE_NOT_FOUND, CLOSE_ROOM_FULL, CLOSE_UNAUTHORIZED };

const HEARTBEAT_MS = 30_000;
const MAX_MESSAGE_BYTES = 4 * 1024 * 1024;

export interface RealtimeServer {
  port: number;
  registry: RoomRegistry;
  close(): Promise<void>;
}

export interface StartOptions {
  config: Pick<
    RealtimeConfig,
    | 'REALTIME_PORT'
    | 'TOKEN_SECRET'
    | 'FLUSH_INTERVAL_MS'
    | 'COMPACT_THRESHOLD'
    | 'ROOM_IDLE_MS'
    | 'INSTANCE_ID'
  > &
    Partial<Pick<RealtimeConfig, 'MAX_ROOM_BYTES' | 'MAX_ROOM_CONNECTIONS'>>;
  prisma: PrismaClient;
  relay?: Relay;
  timeouts?: StoreTimeouts;
  log?: (message: string) => void;
}

/**
 * Starts the WebSocket server. Clients connect to `/<anything>/<roomId>?token=…`
 * (the stock y-websocket client appends the room name to the server URL).
 */
export async function startRealtimeServer(options: StartOptions): Promise<RealtimeServer> {
  const { config, prisma } = options;
  const log = options.log ?? ((m: string) => console.log(`[realtime ${config.INSTANCE_ID}] ${m}`));
  const relay = options.relay ?? noopRelay;
  const registry = new RoomRegistry(new DocStore(prisma), relay, {
    flushIntervalMs: config.FLUSH_INTERVAL_MS,
    compactThreshold: config.COMPACT_THRESHOLD,
    maxRoomBytes: config.MAX_ROOM_BYTES ?? 16 * 1024 * 1024,
    maxRoomConnections: config.MAX_ROOM_CONNECTIONS ?? 50,
    roomIdleMs: config.ROOM_IDLE_MS,
    timeouts: options.timeouts,
    log,
  });

  let closing = false;

  const server = http.createServer((req, res) => {
    // Also answers /ws/health, so the health check works through the proxy.
    if (req.url === '/health' || req.url?.endsWith('/ws/health')) {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', instance: config.INSTANCE_ID, ...registry.stats() }));
      return;
    }
    if (req.url === '/stats') {
      // Process figures for load tests and monitoring. No room or user details.
      const cpu = process.cpuUsage();
      const memory = process.memoryUsage();
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          instance: config.INSTANCE_ID,
          ...registry.stats(),
          rssBytes: memory.rss,
          heapUsedBytes: memory.heapUsed,
          cpuUserMicros: cpu.user,
          cpuSystemMicros: cpu.system,
          uptimeSeconds: process.uptime(),
        }),
      );
      return;
    }
    res.writeHead(404).end();
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
  server.on('upgrade', (req, socket, head) => {
    if (closing) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => onConnection(ws, req));
  });

  function onConnection(ws: WebSocket, req: http.IncomingMessage): void {
    // Set before anything else: `ws` keeps reading until the close handshake ends, so
    // a rejected client can still send a malformed frame, and an 'error' event without
    // a listener would take the whole process down.
    ws.on('error', () => ws.terminate());
    if (closing) {
      ws.close(1001, 'Server shutting down');
      return;
    }
    // The path comes from the client and may not parse (`//`), so don't let it throw.
    const url = URL.parse(req.url ?? '/', 'http://localhost');
    const roomId = url?.pathname.split('/').filter(Boolean).pop() ?? '';
    if (!url || !isRoomId(roomId)) {
      ws.close(CLOSE_NOT_FOUND, 'Unknown room');
      return;
    }
    const claims = verifyToken(url.searchParams.get('token') ?? '', config.TOKEN_SECRET);
    if (!claims || claims.rid !== roomId) {
      ws.close(CLOSE_UNAUTHORIZED, 'Invalid or expired token');
      return;
    }
    // Sessions are counted by the API when a participant joins, not per socket:
    // reconnects and extra tabs would inflate the count.
    registry.get(roomId).addConnection(ws, claims);
  }

  const heartbeat = setInterval(() => registry.forEach((room) => room.heartbeat()), HEARTBEAT_MS);

  await new Promise<void>((resolve) => server.listen(config.REALTIME_PORT, resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : config.REALTIME_PORT;

  return {
    port,
    registry,
    async close() {
      closing = true;
      clearInterval(heartbeat);
      // Stop accepting new HTTP/WS connections before draining rooms.
      const serverClosed = new Promise<void>((resolve) => server.close(() => resolve()));
      server.closeIdleConnections();
      await registry.closeAll();
      for (const client of wss.clients) client.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      server.closeAllConnections();
      await serverClosed;
    },
  };
}
