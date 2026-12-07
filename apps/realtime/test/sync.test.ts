import type { PrismaClient } from '@pairprep/db';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  connect,
  createPrisma,
  createRoom,
  resetDb,
  startServer,
  synced,
  type TestClient,
  type TestServer,
  tokenFor,
  waitFor,
} from './helpers.js';

let prisma: PrismaClient;
let ts: TestServer;
let clients: TestClient[] = [];

const open = (roomId: string, token?: string) => {
  const c = connect(ts.url, roomId, token);
  clients.push(c);
  return c;
};

beforeAll(() => {
  prisma = createPrisma();
});
afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await resetDb(prisma);
  ts = await startServer(prisma);
});
afterEach(async () => {
  clients.forEach((c) => c.destroy());
  clients = [];
  await ts.server.close();
});

describe('document sync', () => {
  it('syncs edits between two clients in both directions', async () => {
    const roomId = await createRoom(prisma);
    const a = open(roomId);
    const b = open(roomId);
    await Promise.all([synced(a), synced(b)]);

    a.text.insert(0, 'hello');
    await waitFor(() => b.text.toString() === 'hello');
    b.text.insert(5, ' world');
    await waitFor(() => a.text.toString() === 'hello world');
  });

  it('merges simultaneous edits so both clients end with identical text', async () => {
    const roomId = await createRoom(prisma);
    const a = open(roomId);
    const b = open(roomId);
    await Promise.all([synced(a), synced(b)]);

    for (let i = 0; i < 50; i++) {
      a.text.insert(a.text.length, 'a');
      b.text.insert(0, 'b');
    }
    await waitFor(() => a.text.length === 100 && b.text.length === 100);
    expect(a.text.toString()).toBe(b.text.toString());
  });

  it('keeps rooms separate', async () => {
    const one = await createRoom(prisma);
    const two = await createRoom(prisma);
    const a = open(one);
    const b = open(two);
    await Promise.all([synced(a), synced(b)]);
    a.text.insert(0, 'only in one');
    await new Promise((r) => setTimeout(r, 100));
    expect(b.text.toString()).toBe('');
  });

  it('merges offline edits after a reconnect without losing text', async () => {
    const roomId = await createRoom(prisma);
    const a = open(roomId);
    const b = open(roomId);
    await Promise.all([synced(a), synced(b)]);
    a.text.insert(0, 'shared\n');
    await waitFor(() => b.text.toString() === 'shared\n');

    a.provider.disconnect();
    a.text.insert(a.text.length, 'offline edit by A\n');
    b.text.insert(b.text.length, 'online edit by B\n');
    await new Promise((r) => setTimeout(r, 100));
    expect(a.text.toString()).not.toContain('online edit by B');

    a.provider.connect();
    await waitFor(
      () =>
        a.text.toString() === b.text.toString() &&
        a.text.toString().includes('offline edit by A') &&
        a.text.toString().includes('online edit by B'),
    );
  });
});

describe('presence', () => {
  it('shares awareness state and removes it when a client leaves', async () => {
    const roomId = await createRoom(prisma);
    const a = open(roomId);
    const b = open(roomId);
    await Promise.all([synced(a), synced(b)]);

    a.provider.awareness.setLocalStateField('user', { name: 'Ada', color: '#2457d6' });
    const aId = a.doc.clientID;
    await waitFor(
      () =>
        (b.provider.awareness.getStates().get(aId) as { user?: { name: string } } | undefined)?.user
          ?.name === 'Ada',
    );

    a.destroy();
    clients = clients.filter((c) => c !== a);
    await waitFor(() => !b.provider.awareness.getStates().has(aId));
  });
});

describe('access control', () => {
  const closeCode = (c: TestClient) =>
    new Promise<number>((resolve) => {
      c.provider.on('connection-close', (event) => resolve(event?.code ?? 0));
    });

  it('rejects a connection with an invalid token', async () => {
    const roomId = await createRoom(prisma);
    const c = open(roomId, 'not-a-token');
    expect(await closeCode(c)).toBe(4401);
  });

  it('rejects a token issued for a different room', async () => {
    const roomId = await createRoom(prisma);
    const other = await createRoom(prisma);
    const c = open(roomId, tokenFor(other));
    expect(await closeCode(c)).toBe(4401);
  });

  it('rejects an expired token', async () => {
    const roomId = await createRoom(prisma);
    const c = open(roomId, tokenFor(roomId, 'Ada', -10));
    expect(await closeCode(c)).toBe(4401);
  });

  it('counts sessions anonymously', async () => {
    const roomId = await createRoom(prisma);
    const a = open(roomId);
    await synced(a);
    let value = 0;
    for (let i = 0; i < 50 && value === 0; i++) {
      const metric = await prisma.dailyMetric.findFirst({ where: { metric: 'sessions' } });
      value = metric?.value ?? 0;
      if (value === 0) await new Promise((r) => setTimeout(r, 20));
    }
    expect(value).toBe(1);
  });
});
