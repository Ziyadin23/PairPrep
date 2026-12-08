import { isRoomId } from '@pairprep/shared';
import { verifyToken } from '@pairprep/shared/server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetState, startApp, type TestContext } from './helpers';

const SECRET = 'test-token-secret-0123456789abcdef';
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

async function createRoom(name?: string) {
  const res = await request(ctx.server)
    .post('/rooms')
    .send(name ? { name } : {});
  expect(res.status).toBe(201);
  return res.body as { room: { id: string; name: string }; hostKey: string };
}

describe('POST /rooms', () => {
  it('creates a room with an unguessable id and a host key', async () => {
    const { room, hostKey } = await createRoom('Graphs practice');
    expect(isRoomId(room.id)).toBe(true);
    expect(isRoomId(hostKey)).toBe(true);
    expect(room.name).toBe('Graphs practice');

    const stored = await ctx.prisma.room.findUniqueOrThrow({ where: { id: room.id } });
    expect(stored.hostKeyHash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored.hostKeyHash).not.toContain(hostKey);
  });

  it('uses a default name', async () => {
    const { room } = await createRoom();
    expect(room.name).toBe('Practice room');
  });

  it('rejects a name that is too long', async () => {
    const res = await request(ctx.server)
      .post('/rooms')
      .send({ name: 'x'.repeat(81) });
    expect(res.status).toBe(400);
  });

  it('counts created rooms anonymously', async () => {
    await createRoom();
    await createRoom();
    const metrics = await ctx.prisma.dailyMetric.findMany();
    expect(metrics).toHaveLength(1);
    expect(metrics[0]).toMatchObject({ metric: 'rooms_created', value: 2 });
  });

  it('rate-limits room creation per IP', async () => {
    for (let i = 0; i < 10; i++) await createRoom();
    const res = await request(ctx.server).post('/rooms').send({});
    expect(res.status).toBe(429);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });
});

describe('GET /rooms/:id', () => {
  it('returns room metadata without secrets', async () => {
    const { room } = await createRoom('Mock interview');
    const res = await request(ctx.server).get(`/rooms/${room.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: room.id,
      name: 'Mock interview',
      createdAt: expect.any(String),
    });
  });

  it('returns 404 for unknown and malformed ids', async () => {
    expect((await request(ctx.server).get('/rooms/AAAAAAAAAAAAAAAAAAAAAA')).status).toBe(404);
    expect((await request(ctx.server).get('/rooms/not-an-id')).status).toBe(404);
  });
});

describe('POST /rooms/:id/join', () => {
  it('issues a guest token for a display name', async () => {
    const { room } = await createRoom();
    const res = await request(ctx.server)
      .post(`/rooms/${room.id}/join`)
      .send({ displayName: '  Grace ' });
    expect(res.status).toBe(200);
    expect(res.body.participant).toMatchObject({ name: 'Grace', role: 'guest' });
    expect(res.body.participant.color).toMatch(/^#[0-9a-f]{6}$/);

    const claims = verifyToken(res.body.token, SECRET);
    expect(claims).toMatchObject({ rid: room.id, name: 'Grace', role: 'guest' });
  });

  it('makes the creator host when the host key is presented', async () => {
    const { room, hostKey } = await createRoom();
    const res = await request(ctx.server)
      .post(`/rooms/${room.id}/join`)
      .send({ displayName: 'Ada', hostKey });
    expect(res.status).toBe(200);
    expect(res.body.participant.role).toBe('host');
    expect(verifyToken(res.body.token, SECRET)?.role).toBe('host');
  });

  it('rejects a wrong host key', async () => {
    const { room } = await createRoom();
    const res = await request(ctx.server)
      .post(`/rooms/${room.id}/join`)
      .send({ displayName: 'Mallory', hostKey: 'AAAAAAAAAAAAAAAAAAAAAA' });
    expect(res.status).toBe(403);
  });

  it('requires a display name', async () => {
    const { room } = await createRoom();
    const res = await request(ctx.server).post(`/rooms/${room.id}/join`).send({ displayName: '' });
    expect(res.status).toBe(400);
  });

  it('counts one session per join', async () => {
    const { room } = await createRoom();
    await request(ctx.server).post(`/rooms/${room.id}/join`).send({ displayName: 'Ada' });
    await request(ctx.server).post(`/rooms/${room.id}/join`).send({ displayName: 'Grace' });
    const metric = await ctx.prisma.dailyMetric.findFirst({ where: { metric: 'sessions' } });
    expect(metric?.value).toBe(2);
  });

  it('returns 404 for a room that does not exist', async () => {
    const res = await request(ctx.server)
      .post('/rooms/AAAAAAAAAAAAAAAAAAAAAA/join')
      .send({ displayName: 'Ada' });
    expect(res.status).toBe(404);
  });
});
