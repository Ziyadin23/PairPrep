import type { PrismaClient } from '@pairprep/db';
import { Redis } from 'ioredis';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { totalConnections } from '../src/presence.js';
import { RedisRelay } from '../src/relay-redis.js';
import {
  connect,
  createPrisma,
  createRoom,
  resetDb,
  startServer,
  synced,
  type TestClient,
  type TestServer,
  waitFor,
} from './helpers.js';

const REDIS_URL = process.env.REDIS_URL!;

let prisma: PrismaClient;
let redis: Redis;
let servers: { ts: TestServer; relay: RedisRelay }[] = [];
let clients: TestClient[] = [];

async function instance(id: string, overrides: Parameters<typeof startServer>[1] = {}) {
  const relay = new RedisRelay(REDIS_URL, id);
  const ts = await startServer(prisma, { INSTANCE_ID: id, relay, ...overrides });
  servers.push({ ts, relay });
  return ts;
}
function open(ts: TestServer, roomId: string) {
  const c = connect(ts.url, roomId);
  clients.push(c);
  return c;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeAll(() => {
  prisma = createPrisma();
  redis = new Redis(REDIS_URL);
});
afterAll(async () => {
  await prisma.$disconnect();
  await redis.quit();
});
beforeEach(async () => {
  await resetDb(prisma);
  await redis.flushdb();
});
afterEach(async () => {
  clients.forEach((c) => c.destroy());
  clients = [];
  for (const { ts, relay } of servers) {
    await ts.server.close();
    await relay.close();
  }
  servers = [];
});

describe('relay between realtime instances', () => {
  it('syncs edits between clients on different instances', async () => {
    const roomId = await createRoom(prisma);
    const one = await instance('one');
    const two = await instance('two');
    const a = open(one, roomId);
    const b = open(two, roomId);
    await Promise.all([synced(a), synced(b)]);

    a.text.insert(0, 'from one ');
    await waitFor(() => b.text.toString() === 'from one ');
    b.text.insert(b.text.length, 'and two');
    await waitFor(() => a.text.toString() === 'from one and two');
  });

  it('converges under simultaneous edits on both instances', async () => {
    const roomId = await createRoom(prisma);
    const one = await instance('one');
    const two = await instance('two');
    const [a, c] = [open(one, roomId), open(one, roomId)];
    const [b, d] = [open(two, roomId), open(two, roomId)];
    await Promise.all([a, b, c, d].map(synced));

    for (let i = 0; i < 25; i++) {
      a.text.insert(0, 'a');
      b.text.insert(b.text.length, 'b');
      c.text.insert(0, 'c');
      d.text.insert(d.text.length, 'd');
    }
    await waitFor(() => [a, b, c, d].every((x) => x.text.length === 100));
    const texts = new Set([a, b, c, d].map((x) => x.text.toString()));
    expect(texts.size).toBe(1);
  });

  it('relays presence, including people leaving', async () => {
    const roomId = await createRoom(prisma);
    const one = await instance('one');
    const two = await instance('two');
    const a = open(one, roomId);
    const b = open(two, roomId);
    await Promise.all([synced(a), synced(b)]);

    a.provider.awareness.setLocalStateField('user', { name: 'Ada' });
    const aId = a.doc.clientID;
    await waitFor(() => b.provider.awareness.getStates().has(aId));

    a.destroy();
    clients = clients.filter((c) => c !== a);
    await waitFor(() => !b.provider.awareness.getStates().has(aId));
  });

  it('gives a newly loaded instance the updates that are not in Postgres yet', async () => {
    const roomId = await createRoom(prisma);
    // Long flush interval: nothing reaches Postgres during this test.
    const one = await instance('one', { FLUSH_INTERVAL_MS: 60_000 });
    const a = open(one, roomId);
    await synced(a);
    a.text.insert(0, 'only in memory on instance one');
    await sleep(100);
    expect(await prisma.docUpdate.count({ where: { roomId } })).toBe(0);

    const two = await instance('two', { FLUSH_INTERVAL_MS: 60_000 });
    const b = open(two, roomId);
    await waitFor(() => b.text.toString() === 'only in memory on instance one');
  });

  it('stores each update once, on the instance that received it', async () => {
    const roomId = await createRoom(prisma);
    const one = await instance('one', { FLUSH_INTERVAL_MS: 20 });
    const two = await instance('two', { FLUSH_INTERVAL_MS: 20 });
    const a = open(one, roomId);
    const b = open(two, roomId);
    await Promise.all([synced(a), synced(b)]);

    a.text.insert(0, 'x');
    await waitFor(() => b.text.toString() === 'x');
    await sleep(200);
    expect(await prisma.docUpdate.count({ where: { roomId } })).toBe(1);
  });

  it('reports connection counts per instance for the active-user total', async () => {
    const { startPresenceReporter } = await import('../src/presence.js');
    const stop = [
      startPresenceReporter({
        redis,
        prisma,
        instanceId: 'one',
        connections: () => 3,
        log: () => {},
      }),
      startPresenceReporter({
        redis,
        prisma,
        instanceId: 'two',
        connections: () => 4,
        log: () => {},
      }),
    ];
    await sleep(200);
    expect(await totalConnections(redis)).toBe(7);
    await sleep(100);
    const peak = await prisma.dailyMetric.findFirst({ where: { metric: 'peak_concurrent' } });
    expect(peak?.value).toBe(7);
    await Promise.all(stop.map((s) => s()));
    expect(await totalConnections(redis)).toBe(0);
  });
});
