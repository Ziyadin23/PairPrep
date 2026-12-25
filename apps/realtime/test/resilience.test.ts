import net from 'node:net';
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
  type TestServer,
  waitFor,
} from './helpers.js';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let prisma: PrismaClient;
let ts: TestServer | undefined;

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
  await ts?.server.close();
  ts = undefined;
});

/** Opens a raw WebSocket handshake, optionally sends bytes after it, and waits for the close. */
function rawUpgrade(port: number, path: string, afterHandshake?: Buffer): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, '127.0.0.1', () =>
      socket.write(
        `GET ${path} HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
          'Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n',
      ),
    );
    const timer = setTimeout(() => socket.destroy(), 1_000);
    socket.once('data', () => afterHandshake && socket.write(afterHandshake));
    socket.on('error', reject);
    socket.on('close', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/** A Prisma client whose transactions (all document writes) fail or never answer on request. */
function flakyPrisma(real: PrismaClient) {
  const state = { down: false, hanging: false, failAfterMs: 0, attempts: 0 };
  const client = new Proxy(real, {
    get(target, key) {
      if (key === '$transaction') state.attempts++;
      if (key === '$transaction' && state.hanging) return () => new Promise(() => undefined);
      if (key === '$transaction' && state.down) {
        return async () => {
          await sleep(state.failAfterMs);
          throw new Error('database is down');
        };
      }
      const value = Reflect.get(target, key) as unknown;
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  return { client, state };
}

async function storedText(roomId: string): Promise<string> {
  const { updates } = await new DocStore(prisma).load(roomId);
  const doc = new Y.Doc();
  updates.forEach((u) => Y.applyUpdate(doc, u));
  return doc.getText('code').toString();
}

describe('hostile connections', () => {
  it('survives a malformed frame on a connection it already rejected', async () => {
    ts = await startServer(prisma);
    // Reserved bits set: `ws` reports a protocol error on the socket.
    await rawUpgrade(ts.server.port, '/ws/not-a-room', Buffer.from([0xff, 0xff, 0xff, 0xff]));

    const c = connect(ts.url, await createRoom(prisma));
    await synced(c);
    c.destroy();
  });

  it('survives an upgrade request whose path is not a valid URL', async () => {
    ts = await startServer(prisma);
    await rawUpgrade(ts.server.port, '//');

    const c = connect(ts.url, await createRoom(prisma));
    await synced(c);
    c.destroy();
  });
});

describe('database outages', () => {
  it('keeps retrying until edits are stored, however long the outage lasts', async () => {
    const roomId = await createRoom(prisma);
    const db = flakyPrisma(prisma);
    // A 1 ms interval makes the backoff reach its tenth failure in about a second.
    ts = await startServer(db.client, { FLUSH_INTERVAL_MS: 1 });
    const c = connect(ts.url, roomId);
    await synced(c);

    db.state.down = true;
    c.text.insert(0, 'written during the outage');
    await waitFor(() => db.state.attempts > 11);
    db.state.down = false;
    c.text.insert(c.text.length, ', and after it');

    await waitFor(async () => {
      return (await storedText(roomId)) === 'written during the outage, and after it';
    }, 8_000);
    c.destroy();
  });

  it('keeps a room in memory after everyone leaves until its edits are stored', async () => {
    const roomId = await createRoom(prisma);
    const db = flakyPrisma(prisma);
    ts = await startServer(db.client, { ROOM_IDLE_MS: 20 });
    const c = connect(ts.url, roomId);
    await synced(c);

    db.state.down = true;
    c.text.insert(0, 'last words');
    await waitFor(() => ts!.server.registry.stats().connections === 1);
    await sleep(50);
    c.destroy();
    await waitFor(() => ts!.server.registry.stats().connections === 0);
    await sleep(200);
    db.state.down = false;

    await waitFor(async () => (await storedText(roomId)) === 'last words');
    await waitFor(() => ts!.server.registry.stats().rooms === 0);
  });

  it('stores everything in order when the server stops during a failing write', async () => {
    const roomId = await createRoom(prisma);
    const db = flakyPrisma(prisma);
    ts = await startServer(db.client, { FLUSH_INTERVAL_MS: 5 });
    const c = connect(ts.url, roomId);
    await synced(c);

    Object.assign(db.state, { down: true, failAfterMs: 150, attempts: 0 });
    c.text.insert(0, 'one');
    await waitFor(() => db.state.attempts === 1);
    // This edit builds on the one being written, and is useless without it.
    c.text.insert(3, ' two');
    await sleep(50);
    const closed = ts.server.close();
    db.state.down = false;
    await closed;
    c.destroy();
    expect(await storedText(roomId)).toBe('one two');
  });

  it('stops in bounded time when the database does not answer at all', async () => {
    const roomId = await createRoom(prisma);
    const db = flakyPrisma(prisma);
    ts = await startServer(db.client, { timeouts: { storeMs: 200, finalSaveMs: 500 } });
    const c = connect(ts.url, roomId);
    await synced(c);
    db.state.hanging = true;
    c.text.insert(0, 'lost on the server, kept in the browser');
    await waitFor(() => db.state.attempts > 0);
    const started = Date.now();
    await ts.server.close();
    expect(Date.now() - started).toBeLessThan(2_000);
    c.destroy();
  });

  it('retries a write that never got an answer', async () => {
    const roomId = await createRoom(prisma);
    const db = flakyPrisma(prisma);
    ts = await startServer(db.client, { timeouts: { storeMs: 200, finalSaveMs: 500 } });
    const c = connect(ts.url, roomId);
    await synced(c);
    db.state.hanging = true;
    c.text.insert(0, 'eventually');
    await waitFor(() => db.state.attempts > 0);
    db.state.hanging = false;
    await waitFor(async () => (await storedText(roomId)) === 'eventually');
    c.destroy();
  });

  it('waits between attempts even while people keep typing', async () => {
    const roomId = await createRoom(prisma);
    const db = flakyPrisma(prisma);
    ts = await startServer(db.client);
    const c = connect(ts.url, roomId);
    await synced(c);
    Object.assign(db.state, { down: true, failAfterMs: 50, attempts: 0 });
    for (let i = 0; i < 100; i++) {
      c.text.insert(c.text.length, 'x');
      await sleep(15);
    }
    // Waiting 40, 80, 160, 320, 640 ms... leaves room for few attempts in 1.5 s.
    expect(db.state.attempts).toBeLessThan(10);
    db.state.down = false;
    await waitFor(async () => (await storedText(roomId)).length === 100);
    c.destroy();
  });
});
