/**
 * Load test: N rooms × M clients typing at the same time through the load balancer.
 *
 *   DATABASE_URL=… TOKEN_SECRET=… pnpm --filter @pairprep/realtime loadtest -- \
 *     --url ws://localhost:8080 --stats http://localhost:1235,http://localhost:1236 \
 *     --rooms 20 --clients 5 --rate 5 --duration 30
 *
 * Each keystroke also stamps the sender's clock into a small shared map in the
 * same transaction; every other client in the room records how long that took
 * to arrive. All clients run in this process, so they share one clock.
 */
import { performance } from 'node:perf_hooks';
import { parseArgs } from 'node:util';
import { createPrismaClient } from '@pairprep/db';
import { randomId, signToken } from '@pairprep/shared/server';
import { WebSocket } from 'ws';
import { WebsocketProvider } from 'y-websocket';
import * as Y from 'yjs';

const { values: args } = parseArgs({
  options: {
    url: { type: 'string', default: 'ws://localhost:8080' },
    stats: { type: 'string', default: '' },
    rooms: { type: 'string', default: '10' },
    clients: { type: 'string', default: '4' },
    rate: { type: 'string', default: '5' },
    duration: { type: 'string', default: '20' },
    json: { type: 'boolean', default: false },
  },
});

const ROOMS = Number(args.rooms);
const CLIENTS = Number(args.clients);
const RATE = Number(args.rate);
const DURATION_S = Number(args.duration);
const STATS_URLS = args.stats ? args.stats.split(',') : [];
const SECRET = process.env.TOKEN_SECRET;
if (!SECRET) throw new Error('Set TOKEN_SECRET to the realtime servers’ secret');

interface Stats {
  instance: string;
  connections: number;
  rssBytes: number;
  cpuUserMicros: number;
  cpuSystemMicros: number;
}

interface Client {
  room: string;
  key: string;
  doc: Y.Doc;
  provider: WebsocketProvider;
  synced: boolean;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const percentile = (sorted: number[], p: number) =>
  sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]! : NaN;

async function sampleStats(): Promise<Stats[]> {
  return Promise.all(
    STATS_URLS.map(async (u) => (await fetch(`${u}/stats`)).json() as Promise<Stats>),
  );
}

async function main() {
  const prisma = createPrismaClient();
  const roomIds = Array.from({ length: ROOMS }, () => randomId());
  await prisma.room.createMany({
    data: roomIds.map((id) => ({ id, name: 'Load test', hostKeyHash: '0'.repeat(64) })),
  });

  const latencies: number[] = [];
  const clients: Client[] = [];
  let failedConnections = 0;

  const before = await sampleStats();
  const wallStart = performance.now();
  const loadCpuStart = process.cpuUsage();

  // Connect everyone, a few at a time.
  const connectStart = performance.now();
  for (const room of roomIds) {
    for (let i = 0; i < CLIENTS; i++) {
      const doc = new Y.Doc();
      const key = `c${clients.length}`;
      const token = signToken(
        {
          rid: room,
          pid: randomId(),
          name: key,
          color: '#2457d6',
          role: 'guest',
          exp: Date.now() / 1000 + 3600,
        },
        SECRET!,
      );
      const provider = new WebsocketProvider(args.url!, room, doc, {
        params: { room, token },
        WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket,
        disableBc: true,
        resyncInterval: -1,
      });
      const client: Client = { room, key, doc, provider, synced: false };
      provider.on('sync', (s: boolean) => (client.synced = s));
      provider.awareness.setLocalStateField('user', { name: key });
      doc.getMap<{ t: number }>('probe').observe((event, tx) => {
        if (tx.local) return;
        const now = performance.now();
        for (const k of event.keysChanged) {
          if (k === key) continue;
          const stamp = doc.getMap<{ t: number }>('probe').get(k);
          if (stamp) latencies.push(now - stamp.t);
        }
      });
      clients.push(client);
    }
    await sleep(20);
  }
  const deadline = performance.now() + 30_000;
  while (clients.some((c) => !c.synced) && performance.now() < deadline) await sleep(50);
  failedConnections = clients.filter((c) => !c.synced).length;
  const connectMs = performance.now() - connectStart;

  // Typing phase.
  const typingStart = performance.now();
  let keystrokes = 0;
  let midStats: Stats[] = [];
  const timers = clients.map((c) =>
    setInterval(
      () => {
        if (!c.synced) return;
        const text = c.doc.getText('code');
        c.doc.transact(() => {
          text.insert(Math.floor(Math.random() * (text.length + 1)), 'x');
          c.doc.getMap('probe').set(c.key, { t: performance.now() });
        });
        keystrokes++;
      },
      1000 / RATE + Math.random() * 20,
    ),
  );
  await sleep((DURATION_S * 1000) / 2);
  midStats = await sampleStats();
  await sleep((DURATION_S * 1000) / 2);
  timers.forEach(clearInterval);
  const typingMs = performance.now() - typingStart;

  // Let the last updates arrive, then check every room converged.
  await sleep(3000);
  const byRoom = new Map<string, string[]>();
  for (const c of clients) {
    byRoom.set(c.room, [...(byRoom.get(c.room) ?? []), c.doc.getText('code').toString()]);
  }
  const converged = [...byRoom.values()].filter((texts) => new Set(texts).size === 1).length;

  const after = await sampleStats();
  const wallMs = performance.now() - wallStart;
  const loadCpu = process.cpuUsage(loadCpuStart);

  clients.forEach((c) => {
    c.provider.destroy();
    c.doc.destroy();
  });
  await sleep(500);
  await prisma.room.deleteMany({ where: { id: { in: roomIds } } });
  await prisma.$disconnect();

  latencies.sort((a, b) => a - b);
  const instances = after.map((a, i) => {
    const b = before[i]!;
    const cpuMicros = a.cpuUserMicros + a.cpuSystemMicros - b.cpuUserMicros - b.cpuSystemMicros;
    return {
      instance: a.instance,
      connectionsDuringTest: midStats[i]?.connections ?? 0,
      cpuPercent: Math.round((cpuMicros / 1000 / wallMs) * 1000) / 10,
      rssMb: Math.round((midStats[i]?.rssBytes ?? a.rssBytes) / 1e6),
    };
  });
  const result = {
    rooms: ROOMS,
    clientsPerRoom: CLIENTS,
    connections: clients.length,
    failedConnections,
    connectSeconds: Math.round(connectMs / 100) / 10,
    keystrokesPerSecond: Math.round(keystrokes / (typingMs / 1000)),
    latencySamples: latencies.length,
    latencyMs: {
      p50: Math.round(percentile(latencies, 50) * 10) / 10,
      p95: Math.round(percentile(latencies, 95) * 10) / 10,
      p99: Math.round(percentile(latencies, 99) * 10) / 10,
      max: Math.round((latencies.at(-1) ?? NaN) * 10) / 10,
    },
    roomsConverged: `${converged}/${ROOMS}`,
    instances,
    loadGeneratorCpuPercent:
      Math.round(((loadCpu.user + loadCpu.system) / 1000 / wallMs) * 1000) / 10,
  };

  if (args.json) {
    console.log(JSON.stringify(result));
  } else {
    console.log(JSON.stringify(result, null, 2));
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
