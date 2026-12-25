import { createPublicKey, verify } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RunQueue } from '../src/runs/run-queue';
import { okResponse, startFakePiston } from './fake-piston';
import { resetState, startApp, type TestContext } from './helpers';

let ctx: TestContext;
let piston: Awaited<ReturnType<typeof startFakePiston>>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeAll(async () => {
  piston = await startFakePiston();
  process.env.PISTON_URL = piston.url;
  process.env.RUN_CONCURRENCY = '2';
  process.env.RUN_QUEUE_MAX = '3';
  ctx = await startApp();
});
afterAll(async () => {
  await ctx.app.close();
  await piston.close();
});
beforeEach(async () => {
  await resetState(ctx);
  piston.reset();
});

async function newRoom() {
  const res = await request(ctx.server).post('/rooms').send({});
  return res.body.room.id as string;
}

async function join(roomId: string, name = 'Ada') {
  const res = await request(ctx.server).post(`/rooms/${roomId}/join`).send({ displayName: name });
  return res.body.token as string;
}

function run(
  roomId: string,
  token: string,
  body: object = { language: 'python', code: 'print(1)' },
) {
  return request(ctx.server)
    .post(`/rooms/${roomId}/runs`)
    .set('authorization', `Bearer ${token}`)
    .send(body);
}

describe('POST /rooms/:id/runs', () => {
  it('runs code in the sandbox and returns its output', async () => {
    piston.setHandler(() => okResponse('42\n'));
    const roomId = await newRoom();
    const token = await join(roomId);

    const res = await run(roomId, token, { language: 'python', code: 'print(42)', stdin: 'x' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'OK', stdout: '42\n', exitCode: 0 });

    // The request to Piston carries the limits.
    expect(piston.state.requests[0]).toMatchObject({
      language: 'python',
      stdin: 'x',
      run_timeout: 5000,
      run_memory_limit: 268435456,
    });
  });

  it('returns a copy of the result signed for the room, naming the caller', async () => {
    piston.setHandler(() => okResponse('42\n'));
    const roomId = await newRoom();
    const token = await join(roomId, 'Grace');
    const res = await run(roomId, token);

    const { payload, signature } = res.body.signed;
    const key = (await request(ctx.server).get('/signing-key')).body;
    expect(key.alg).toBe('Ed25519');
    const publicKey = createPublicKey({
      key: { kty: 'OKP', crv: 'Ed25519', x: key.publicKey },
      format: 'jwk',
    });
    expect(verify(null, Buffer.from(payload), publicKey, Buffer.from(signature, 'base64url'))).toBe(
      true,
    );
    const { signed: _, ...result } = res.body;
    expect(JSON.parse(payload)).toMatchObject({
      v: 1,
      type: 'run',
      rid: roomId,
      by: 'Grace',
      language: 'python',
      result,
    });
  });

  it('records run metadata without code or output, and counts runs', async () => {
    const roomId = await newRoom();
    const token = await join(roomId);
    await run(roomId, token);

    const runs = await ctx.prisma.codeRun.findMany();
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ roomId, language: 'python', kind: 'RUN', status: 'OK' });
    expect(JSON.stringify(runs[0])).not.toContain('print(1)');
    const metric = await ctx.prisma.dailyMetric.findFirst({ where: { metric: 'runs' } });
    expect(metric?.value).toBe(1);
  });

  it('requires a participant token for this room', async () => {
    const roomId = await newRoom();
    const other = await newRoom();
    expect((await request(ctx.server).post(`/rooms/${roomId}/runs`).send({})).status).toBe(401);
    expect((await run(roomId, 'garbage')).status).toBe(401);
    expect((await run(roomId, await join(other))).status).toBe(403);
    expect(piston.state.requests).toHaveLength(0);
  });

  it('validates the language and code size', async () => {
    const roomId = await newRoom();
    const token = await join(roomId);
    expect((await run(roomId, token, { language: 'cobol', code: '' })).status).toBe(400);
    expect(
      (await run(roomId, token, { language: 'python', code: 'x'.repeat(70_000) })).status,
    ).toBe(400);
  });

  it('rate-limits runs per participant', async () => {
    const roomId = await newRoom();
    const token = await join(roomId);
    for (let i = 0; i < 6; i++) expect((await run(roomId, token)).status).toBe(200);
    const limited = await run(roomId, token);
    expect(limited.status).toBe(429);
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);

    // Someone else in the room can still run.
    expect((await run(roomId, await join(roomId, 'Grace'))).status).toBe(200);
  });

  it('rate-limits runs per room', async () => {
    const roomId = await newRoom();
    const tokens = await Promise.all(['A', 'B', 'C'].map((n) => join(roomId, n)));
    // 6 + 6 + 3 = 15 runs use up the room's burst.
    for (const [i, token] of tokens.entries()) {
      for (let k = 0; k < (i < 2 ? 6 : 3); k++) expect((await run(roomId, token)).status).toBe(200);
    }
    const fresh = await join(roomId, 'D');
    expect((await run(roomId, fresh)).status).toBe(429);
  });

  it('never runs more jobs at once than RUN_CONCURRENCY', async () => {
    piston.setHandler(async () => {
      await sleep(150);
      return okResponse('done\n');
    });
    const roomId = await newRoom();
    const tokens = await Promise.all(['A', 'B'].map((n) => join(roomId, n)));
    // Three overlapping runs (staying under RUN_QUEUE_MAX=3): two run, one waits.
    const results = await Promise.all(
      Array.from({ length: 3 }, (_, i) => run(roomId, tokens[i % 2]!)),
    );
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(piston.state.maxInFlight).toBe(2);
    expect(piston.state.requests).toHaveLength(3);
  });

  it('rejects new runs with 503 when the queue is full', async () => {
    piston.setHandler(async () => {
      await sleep(1000);
      return okResponse('slow\n');
    });
    const roomId = await newRoom();
    const tokens = await Promise.all(['A', 'B'].map((n) => join(roomId, n)));
    const pending = [];
    // 2 run at once and 3 wait; the 6th finds the queue full.
    for (let i = 0; i < 6; i++) {
      pending.push(run(roomId, tokens[i % 2]!).then((r) => r.status));
      await sleep(60);
    }
    const statuses = await Promise.all(pending);
    expect(statuses.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
    expect(statuses[5]).toBe(503);
  });

  it('does not run a job after its request gave up waiting', async () => {
    const queue = ctx.app.get(RunQueue);
    const original = queue.waitTimeoutMs;
    piston.setHandler(async () => {
      await sleep(900);
      return okResponse('slow\n');
    });
    const roomId = await newRoom();
    const token = await join(roomId);
    try {
      queue.waitTimeoutMs = 300;
      // Two jobs occupy the workers, so the third is still waiting when it times out.
      const results = await Promise.all([1, 2, 3].map(() => run(roomId, token)));
      expect(results.map((r) => r.status)).toEqual([504, 504, 504]);
      await sleep(1_200);
      expect(piston.state.requests).toHaveLength(2);
      expect(await queue.depth()).toEqual({ waiting: 0, active: 0 });
    } finally {
      queue.waitTimeoutMs = original;
    }
  });

  it('reports an internal error if the runner fails', async () => {
    piston.setHandler(() => 500);
    const roomId = await newRoom();
    const res = await run(roomId, await join(roomId));
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('INTERNAL_ERROR');
    expect(res.body.stderr).toMatch(/could not run/);
  });
});
