import net from 'node:net';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { RunQueue } from '../src/runs/run-queue';
import { okResponse, startFakePiston } from './fake-piston';
import { startApp, type TestContext } from './helpers';

/** Forwards to the test Redis until told to stop, to imitate Redis going away. */
async function startRedisProxy(target: URL) {
  const sockets = new Set<net.Socket>();
  const server = net.createServer((client) => {
    const upstream = net.connect(Number(target.port || 6379), target.hostname);
    for (const s of [client, upstream]) {
      sockets.add(s);
      s.on('error', () => undefined);
      s.on('close', () => {
        sockets.delete(s);
        client.destroy();
        upstream.destroy();
      });
    }
    client.pipe(upstream).pipe(client);
  });
  const listen = (port: number) =>
    new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  await listen(0);
  const { port } = server.address() as AddressInfo;
  return {
    port,
    up: () => listen(port),
    down: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        sockets.forEach((s) => s.destroy());
      }),
  };
}

let ctx: TestContext;
let redis: Awaited<ReturnType<typeof startRedisProxy>>;
let piston: Awaited<ReturnType<typeof startFakePiston>>;
const originalUrl = process.env.REDIS_URL!;

beforeAll(async () => {
  const target = new URL(originalUrl);
  redis = await startRedisProxy(target);
  process.env.REDIS_URL = `redis://127.0.0.1:${redis.port}${target.pathname}`;
  piston = await startFakePiston();
  process.env.PISTON_URL = piston.url;
  ctx = await startApp();
});
afterAll(async () => {
  await piston.close();
  process.env.REDIS_URL = originalUrl;
});

async function redisReturns(): Promise<void> {
  await redis.up();
  for (let i = 0; i < 50; i++) {
    if ((await request(ctx.server).get('/health')).status === 200) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('The API did not recover');
}

it('answers clearly while Redis is down, and recovers when it returns', async () => {
  const healthy = await request(ctx.server).get('/health');
  expect(healthy.body).toMatchObject({ status: 'ok', redis: 'ok' });

  await redis.down();

  const health = await request(ctx.server).get('/health').timeout(5_000);
  expect(health.status).toBe(503);
  expect(health.body).toMatchObject({ status: 'degraded', db: 'ok', redis: 'down' });

  // Rate limits live in Redis. Say the service is unavailable, not "Internal server error".
  const create = await request(ctx.server).post('/rooms').send({}).timeout(5_000);
  expect(create.status).toBe(503);
  expect(create.body.message).toMatch(/temporarily unavailable/);

  await redisReturns();
  expect((await request(ctx.server).post('/rooms').send({})).status).toBe(201);
});

it('still answers a run that is waiting when Redis goes down', async () => {
  const room = await request(ctx.server).post('/rooms').send({});
  const path = `/rooms/${room.body.room.id}`;
  const join = await request(ctx.server).post(`${path}/join`).send({ displayName: 'Ada' });
  piston.setHandler(async () => {
    await new Promise((r) => setTimeout(r, 2_500));
    return okResponse('too late\n');
  });
  ctx.app.get(RunQueue).waitTimeoutMs = 1_000;
  const run = request(ctx.server)
    .post(`${path}/runs`)
    .set('authorization', `Bearer ${join.body.token}`)
    .send({ language: 'python', code: 'print(1)' })
    .timeout(5_000)
    .then((res) => res.status);
  await new Promise((r) => setTimeout(r, 400));
  await redis.down();
  expect(await run).toBe(504);
  await redisReturns();
});

it('shuts down in bounded time while Redis is down', async () => {
  ctx.app.get(RunQueue).closeTimeoutMs = 1_000;
  await redis.down();
  const started = Date.now();
  await ctx.app.close();
  expect(Date.now() - started).toBeLessThan(5_000);
});
