import type { PrismaClient } from '@pairprep/db';
import * as Y from 'yjs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DocStore } from '../src/persistence.js';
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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let prisma: PrismaClient;
let servers: TestServer[] = [];
let clients: TestClient[] = [];

async function start(overrides: Parameters<typeof startServer>[1] = {}) {
  const ts = await startServer(prisma, overrides);
  servers.push(ts);
  return ts;
}
function open(ts: TestServer, roomId: string) {
  const c = connect(ts.url, roomId);
  clients.push(c);
  return c;
}
async function closeClient(c: TestClient) {
  c.destroy();
  clients = clients.filter((x) => x !== c);
}
async function stop(ts: TestServer) {
  await ts.server.close();
  servers = servers.filter((x) => x !== ts);
}

async function waitForRows(roomId: string, count: number) {
  for (let i = 0; i < 200; i++) {
    if ((await prisma.docUpdate.count({ where: { roomId } })) >= count) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('Updates were not stored');
}

beforeAll(() => {
  prisma = createPrisma();
});
afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await resetDb(prisma);
});
afterEach(async () => {
  clients.forEach((c) => c.destroy());
  clients = [];
  await Promise.all(servers.map((s) => s.server.close()));
  servers = [];
});

describe('persistence', () => {
  it('stores updates in an append-only log, batched', async () => {
    const roomId = await createRoom(prisma);
    const ts = await start({ FLUSH_INTERVAL_MS: 200 });
    const a = open(ts, roomId);
    await synced(a);
    for (const ch of 'typing fast') a.text.insert(a.text.length, ch);
    await sleep(400);
    const rows = await prisma.docUpdate.count({ where: { roomId } });
    // 11 keystrokes inside one flush window become a single row.
    expect(rows).toBe(1);
  });

  it('reloads a room after a server restart', async () => {
    const roomId = await createRoom(prisma);
    const first = await start();
    const a = open(first, roomId);
    await synced(a);
    a.text.insert(0, 'def solve():\n    return 42\n');
    a.doc.getMap('meta').set('language', 'python');
    await waitForRows(roomId, 1);
    await closeClient(a);
    await stop(first);

    const second = await start();
    const b = open(second, roomId);
    await synced(b);
    expect(b.text.toString()).toBe('def solve():\n    return 42\n');
    expect(b.doc.getMap('meta').get('language')).toBe('python');
  });

  it('keeps edits made while the server was down', async () => {
    const roomId = await createRoom(prisma);
    const first = await start();
    const a = open(first, roomId);
    await synced(a);
    a.text.insert(0, 'before restart\n');
    await waitForRows(roomId, 1);
    await stop(first);

    // The client keeps editing while disconnected...
    a.text.insert(a.text.length, 'while down\n');
    a.provider.disconnect();

    // ...and the restarted server receives and stores those edits on reconnect.
    const second = await start({ REALTIME_PORT: Number(new URL(first.url).port) });
    a.provider.connect();
    await synced(a);
    const b = open(second, roomId);
    await waitFor(() => b.text.toString() === 'before restart\nwhile down\n');
    await closeClient(a);
    await closeClient(b);
    await stop(second);

    const third = await start();
    const c = open(third, roomId);
    await waitFor(() => c.text.toString() === 'before restart\nwhile down\n');
  });

  it('writes compacted snapshots and loads from them', async () => {
    const roomId = await createRoom(prisma);
    const ts = await start({ FLUSH_INTERVAL_MS: 10, COMPACT_THRESHOLD: 3 });
    const a = open(ts, roomId);
    await synced(a);
    for (let i = 0; i < 8; i++) {
      a.text.insert(a.text.length, `line ${i}\n`);
      await new Promise((r) => setTimeout(r, 40));
    }
    await sleep(200);

    const snapshots = await prisma.docSnapshot.findMany({ where: { roomId } });
    // Superseded snapshots are pruned so each room retains only its latest compacted state.
    expect(snapshots).toHaveLength(1);
    // The log is kept in full for replay.
    expect(await prisma.docUpdate.count({ where: { roomId } })).toBe(8);

    const loaded = await new DocStore(prisma).load(roomId);
    expect(loaded.sinceSnapshot).toBeLessThan(3);
    const doc = new Y.Doc();
    loaded.updates.forEach((u) => Y.applyUpdate(doc, u));
    expect(doc.getText('code').toString()).toBe(a.text.toString());
  });

  it('saves everything when the last client leaves', async () => {
    const roomId = await createRoom(prisma);
    const ts = await start({ FLUSH_INTERVAL_MS: 60_000 });
    const a = open(ts, roomId);
    await synced(a);
    a.text.insert(0, 'saved on leave');
    await waitFor(() => ts.server.registry.stats().connections === 1);
    await new Promise((r) => setTimeout(r, 50));
    await closeClient(a);
    await waitFor(() => ts.server.registry.stats().rooms === 0);

    const loaded = await new DocStore(prisma).load(roomId);
    const doc = new Y.Doc();
    loaded.updates.forEach((u) => Y.applyUpdate(doc, u));
    expect(doc.getText('code').toString()).toBe('saved on leave');
  });
});
