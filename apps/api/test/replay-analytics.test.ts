import { randomId } from '@pairprep/shared/server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetState, startApp, type TestContext } from './helpers';

let ctx: TestContext;

beforeAll(async () => {
  ctx = await startApp();
});
afterAll(async () => {
  await ctx.app.close();
});
beforeEach(async () => {
  await resetState(ctx);
});

async function roomWithUpdates(count: number) {
  const id = randomId();
  await ctx.prisma.room.create({ data: { id, name: 'r', hostKeyHash: '0'.repeat(64) } });
  for (let i = 0; i < count; i++) {
    await ctx.prisma.docUpdate.create({ data: { roomId: id, data: Buffer.from([i, i + 1]) } });
  }
  return id;
}

describe('GET /rooms/:id/history', () => {
  it('returns the update log in order, base64-encoded with timestamps', async () => {
    const id = await roomWithUpdates(3);
    const res = await request(ctx.server).get(`/rooms/${id}/history`);
    expect(res.status).toBe(200);
    expect(res.body.next).toBeNull();
    expect(res.body.entries).toHaveLength(3);
    expect(
      res.body.entries.map((e: { update: string }) => [...Buffer.from(e.update, 'base64')]),
    ).toEqual([
      [0, 1],
      [1, 2],
      [2, 3],
    ]);
    expect(typeof res.body.entries[0].ts).toBe('number');
  });

  it('pages through long logs', async () => {
    const id = await roomWithUpdates(5);
    const first = await request(ctx.server).get(`/rooms/${id}/history?limit=2`);
    expect(first.body.entries).toHaveLength(2);
    expect(first.body.next).toBe(first.body.entries[1].id);

    const ids: string[] = first.body.entries.map((e: { id: string }) => e.id);
    let next = first.body.next;
    while (next) {
      const page = await request(ctx.server).get(`/rooms/${id}/history?limit=2&after=${next}`);
      ids.push(...page.body.entries.map((e: { id: string }) => e.id));
      next = page.body.next;
    }
    expect(ids).toHaveLength(5);
    expect(new Set(ids).size).toBe(5);
  });

  it('does not mix rooms', async () => {
    const a = await roomWithUpdates(2);
    await roomWithUpdates(3);
    const res = await request(ctx.server).get(`/rooms/${a}/history`);
    expect(res.body.entries).toHaveLength(2);
  });

  it('returns 404 for an unknown room and 400 for a bad cursor', async () => {
    expect((await request(ctx.server).get('/rooms/AAAAAAAAAAAAAAAAAAAAAA/history')).status).toBe(
      404,
    );
    const id = await roomWithUpdates(1);
    expect((await request(ctx.server).get(`/rooms/${id}/history?after=abc`)).status).toBe(400);
    // Fits the 19-digit pattern but not a Postgres bigint.
    const tooBig = await request(ctx.server).get(`/rooms/${id}/history?after=9999999999999999999`);
    expect(tooBig.status).toBe(400);
    const max = await request(ctx.server).get(`/rooms/${id}/history?after=9223372036854775807`);
    expect(max.status).toBe(200);
  });
});

describe('GET /analytics/summary', () => {
  it('returns anonymous totals, 30 days of counts and current active users', async () => {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const yesterday = new Date(today.getTime() - 86_400_000);
    await ctx.prisma.dailyMetric.createMany({
      data: [
        { day: today, metric: 'rooms_created', value: 4 },
        { day: yesterday, metric: 'rooms_created', value: 6 },
        { day: today, metric: 'sessions', value: 9 },
        { day: today, metric: 'runs', value: 12 },
        { day: today, metric: 'peak_concurrent', value: 5 },
        { day: yesterday, metric: 'peak_concurrent', value: 8 },
      ],
    });
    const now = Date.now();
    await ctx.redis.hset(
      'pairprep:rt:instances',
      'rt1',
      JSON.stringify({ count: 3, ts: now }),
      'rt2',
      JSON.stringify({ count: 2, ts: now }),
    );

    const res = await request(ctx.server).get('/analytics/summary');
    expect(res.status).toBe(200);
    expect(res.body.totals).toEqual({ roomsCreated: 10, sessions: 9, runs: 12, peakConcurrent: 8 });
    expect(res.body.activeUsers).toBe(5);
    expect(res.body.days).toHaveLength(30);
    expect(res.body.days.at(-1)).toEqual({
      day: today.toISOString().slice(0, 10),
      roomsCreated: 4,
      sessions: 9,
      runs: 12,
      peakConcurrent: 5,
    });
    expect(res.body.days.at(-2).roomsCreated).toBe(6);
  });

  it('works with no data', async () => {
    const res = await request(ctx.server).get('/analytics/summary');
    expect(res.body.totals).toEqual({ roomsCreated: 0, sessions: 0, runs: 0, peakConcurrent: 0 });
    expect(res.body.activeUsers).toBe(0);
  });
});
