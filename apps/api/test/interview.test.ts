import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ProblemsService } from '../src/problems/problems.service';
import { RetentionService } from '../src/rooms/retention.service';
import type { PistonResponse } from '../src/runs/piston';
import { startFakePiston } from './fake-piston';
import { resetState, startApp, type TestContext } from './helpers';

let ctx: TestContext;
let piston: Awaited<ReturnType<typeof startFakePiston>>;
let expectedByInput: Map<string, string>;

const stage = (stdout: string, code = 0) => ({
  stdout,
  stderr: '',
  code,
  signal: null,
  status: code === 0 ? null : 'RE',
  memory: 1,
  wall_time: 10,
});
const reply = (
  run: ReturnType<typeof stage>,
  compile?: ReturnType<typeof stage>,
): PistonResponse => ({
  language: 'python',
  version: '3.12.0',
  run,
  ...(compile ? { compile } : {}),
});

beforeAll(async () => {
  piston = await startFakePiston();
  process.env.PISTON_URL = piston.url;
  ctx = await startApp();
  const problems = ctx.app.get(ProblemsService);
  expectedByInput = new Map(
    problems.testCases('bracket-balance').map((c) => [c.input, c.expected]),
  );
});
afterAll(async () => {
  await ctx.app.close();
  await piston.close();
});
beforeEach(async () => {
  await resetState(ctx);
  piston.reset();
});

async function roomWithHost() {
  const created = await request(ctx.server).post('/rooms').send({});
  const roomId = created.body.room.id as string;
  const host = await request(ctx.server)
    .post(`/rooms/${roomId}/join`)
    .send({ displayName: 'Ada', hostKey: created.body.hostKey });
  const guest = await request(ctx.server)
    .post(`/rooms/${roomId}/join`)
    .send({ displayName: 'Grace' });
  return { roomId, hostToken: host.body.token as string, guestToken: guest.body.token as string };
}

describe('problems', () => {
  it('lists the problem bank', async () => {
    const res = await request(ctx.server).get('/problems');
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThanOrEqual(10);
    expect(res.body[0]).toHaveProperty('slug');
    expect(res.body[0]).not.toHaveProperty('statement');
  });

  it('shows hints to the host only', async () => {
    const { hostToken, guestToken } = await roomWithHost();
    const anonymous = await request(ctx.server).get('/problems/bracket-balance');
    const guest = await request(ctx.server)
      .get('/problems/bracket-balance')
      .set('authorization', `Bearer ${guestToken}`);
    const host = await request(ctx.server)
      .get('/problems/bracket-balance')
      .set('authorization', `Bearer ${hostToken}`);
    expect(anonymous.body.hints).toBeUndefined();
    expect(guest.body.hints).toBeUndefined();
    expect(guest.body.signedHints).toBeUndefined();
    expect(host.body.hints.length).toBeGreaterThan(0);
    expect(host.body.signedHints).toHaveLength(host.body.hints.length);
    expect(JSON.parse(host.body.signedHints[0].payload)).toMatchObject({
      type: 'hint',
      slug: 'bracket-balance',
      index: 0,
      text: host.body.hints[0],
    });
    expect(host.body.starterCode.python).toContain('def bracket_balance(text: str) -> bool:');
    expect(host.body.hiddenTestCount).toBeGreaterThan(0);
  });

  it('returns 404 for an unknown problem', async () => {
    expect((await request(ctx.server).get('/problems/nope')).status).toBe(404);
  });

  it('lists supported languages', async () => {
    const res = await request(ctx.server).get('/languages');
    expect(res.body.map((l: { id: string }) => l.id)).toEqual([
      'javascript',
      'typescript',
      'python',
      'java',
      'cpp',
      'go',
    ]);
  });
});

describe('POST /rooms/:id/submissions', () => {
  const submit = (roomId: string, token: string, body: object) =>
    request(ctx.server)
      .post(`/rooms/${roomId}/submissions`)
      .set('authorization', `Bearer ${token}`)
      .send(body);
  const body = { language: 'python', code: 'solution', problemSlug: 'bracket-balance' };

  it('passes every case for a correct solution', async () => {
    piston.setHandler((req) => reply(stage(`${expectedByInput.get(req.stdin as string)}\n`)));
    const { roomId, guestToken } = await roomWithHost();
    const res = await submit(roomId, guestToken, body);
    expect(res.status).toBe(200);
    expect(res.body.passed).toBe(res.body.total);
    expect(res.body.total).toBe(expectedByInput.size);
    expect(piston.state.requests).toHaveLength(expectedByInput.size);

    const run = await ctx.prisma.codeRun.findFirstOrThrow();
    expect(run).toMatchObject({
      kind: 'TEST',
      status: 'OK',
      passed: res.body.total,
      total: res.body.total,
    });
    expect(JSON.parse(res.body.signed.payload)).toMatchObject({
      type: 'test',
      rid: roomId,
      result: { passed: res.body.total, total: res.body.total },
    });
  });

  it('records a submission with wrong output as WRONG_ANSWER, not OK', async () => {
    piston.setHandler(() => reply(stage('true\n')));
    const { roomId, guestToken } = await roomWithHost();
    const res = await submit(roomId, guestToken, body);
    expect(res.body.passed).toBeLessThan(res.body.total);

    const run = await ctx.prisma.codeRun.findFirstOrThrow();
    expect(run).toMatchObject({ kind: 'TEST', status: 'WRONG_ANSWER', total: res.body.total });
  });

  it('reports pass or fail per case, and shows details only for examples', async () => {
    piston.setHandler(() => reply(stage('true\n')));
    const { roomId, guestToken } = await roomWithHost();
    const res = await submit(roomId, guestToken, body);
    expect(res.body.passed).toBeGreaterThan(0);
    expect(res.body.passed).toBeLessThan(res.body.total);

    const [first, second] = res.body.cases;
    expect(first).toMatchObject({
      hidden: false,
      passed: true,
      expected: 'true',
      actual: 'true\n',
    });
    expect(second).toMatchObject({ hidden: false, passed: false, expected: 'false' });
    const hidden = res.body.cases.filter((c: { hidden: boolean }) => c.hidden);
    expect(hidden.length).toBeGreaterThan(0);
    for (const c of hidden) {
      expect(c).not.toHaveProperty('input');
      expect(c).not.toHaveProperty('expected');
      expect(c).not.toHaveProperty('actual');
    }
  });

  it('stops after a compile error instead of compiling for every case', async () => {
    piston.setHandler(() => reply(stage(''), stage('error: expected ;', 1)));
    const { roomId, guestToken } = await roomWithHost();
    const res = await submit(roomId, guestToken, { ...body, language: 'cpp' });
    expect(res.body.passed).toBe(0);
    expect(res.body.cases[0].status).toBe('COMPILE_ERROR');
    expect(res.body.cases.slice(1).every((c: { status: string }) => c.status === 'REJECTED')).toBe(
      true,
    );
    expect(piston.state.requests).toHaveLength(1);
  });

  it('rejects an unknown problem before running anything', async () => {
    const { roomId, guestToken } = await roomWithHost();
    const res = await submit(roomId, guestToken, { ...body, problemSlug: 'nope' });
    expect(res.status).toBe(404);
    expect(piston.state.requests).toHaveLength(0);
  });

  it('shares the run rate limit', async () => {
    piston.setHandler(() => reply(stage('true\n')));
    const { roomId, guestToken } = await roomWithHost();
    for (let i = 0; i < 6; i++) expect((await submit(roomId, guestToken, body)).status).toBe(200);
    expect((await submit(roomId, guestToken, body)).status).toBe(429);
  });
});

describe('POST /rooms/:id/custom-tests', () => {
  const runCustom = (roomId: string, token: string, body: object) =>
    request(ctx.server)
      .post(`/rooms/${roomId}/custom-tests`)
      .set('authorization', `Bearer ${token}`)
      .send(body);

  it('runs custom test cases and returns a signed custom-test attestation', async () => {
    piston.setHandler((req) => reply(stage(`${String(req.stdin).trim()}!\n`)));
    const { roomId, guestToken } = await roomWithHost();
    const res = await runCustom(roomId, guestToken, {
      language: 'python',
      code: 'print(input() + "!")',
      cases: [
        { input: 'hello', expected: 'hello!' },
        { input: 'world', expected: 'wrong' },
      ],
    });
    expect(res.status).toBe(200);
    expect(res.body.passed).toBe(1);
    expect(res.body.total).toBe(2);
    expect(res.body.cases).toMatchObject([
      { index: 0, hidden: false, passed: true, input: 'hello', expected: 'hello!' },
      { index: 1, hidden: false, passed: false, input: 'world', expected: 'wrong' },
    ]);
    const payload = JSON.parse(res.body.signed.payload);
    expect(payload).toMatchObject({
      type: 'custom-test',
      rid: roomId,
      result: { passed: 1, total: 2 },
    });
    expect(payload.codeSha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it('short-circuits remaining custom cases on compile error', async () => {
    piston.setHandler(() => reply(stage(''), stage('syntax error', 1)));
    const { roomId, guestToken } = await roomWithHost();
    const res = await runCustom(roomId, guestToken, {
      language: 'cpp',
      code: 'broken',
      cases: [
        { input: '1', expected: '1' },
        { input: '2', expected: '2' },
      ],
    });
    expect(res.status).toBe(200);
    expect(res.body.cases[0].status).toBe('COMPILE_ERROR');
    expect(res.body.cases[1].status).toBe('REJECTED');
    expect(piston.state.requests).toHaveLength(1);
  });

  it('rejects empty custom test lists', async () => {
    const { roomId, guestToken } = await roomWithHost();
    const res = await runCustom(roomId, guestToken, {
      language: 'python',
      code: 'print(1)',
      cases: [],
    });
    expect(res.status).toBe(400);
  });
});

describe('room retention', () => {
  it('prunes inactive rooms older than the cutoff while keeping active ones', async () => {
    const oldRoom = await roomWithHost();
    const activeRoom = await roomWithHost();
    const staleDate = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
    await ctx.prisma.room.update({
      where: { id: oldRoom.roomId },
      data: { lastActiveAt: staleDate },
    });

    const retention = ctx.app.get(RetentionService);
    const deleted = await retention.prune(30);
    expect(deleted).toBe(1);
    expect(await ctx.prisma.room.findUnique({ where: { id: oldRoom.roomId } })).toBeNull();
    expect(await ctx.prisma.room.findUnique({ where: { id: activeRoom.roomId } })).not.toBeNull();
  });
});

describe('host notes', () => {
  it('lets the host save and read private notes', async () => {
    const { roomId, hostToken } = await roomWithHost();
    const empty = await request(ctx.server)
      .get(`/rooms/${roomId}/notes`)
      .set('authorization', `Bearer ${hostToken}`);
    expect(empty.body.content).toBe('');

    await request(ctx.server)
      .put(`/rooms/${roomId}/notes`)
      .set('authorization', `Bearer ${hostToken}`)
      .send({ content: 'Strong on edge cases.' })
      .expect(200);
    const saved = await request(ctx.server)
      .get(`/rooms/${roomId}/notes`)
      .set('authorization', `Bearer ${hostToken}`);
    expect(saved.body.content).toBe('Strong on edge cases.');
  });

  it('keeps notes away from guests and strangers', async () => {
    const { roomId, guestToken } = await roomWithHost();
    expect((await request(ctx.server).get(`/rooms/${roomId}/notes`)).status).toBe(401);
    const asGuest = await request(ctx.server)
      .get(`/rooms/${roomId}/notes`)
      .set('authorization', `Bearer ${guestToken}`);
    expect(asGuest.status).toBe(403);
    const write = await request(ctx.server)
      .put(`/rooms/${roomId}/notes`)
      .set('authorization', `Bearer ${guestToken}`)
      .send({ content: 'x' });
    expect(write.status).toBe(403);
  });

  it('does not accept a host token from another room', async () => {
    const one = await roomWithHost();
    const two = await roomWithHost();
    const res = await request(ctx.server)
      .get(`/rooms/${one.roomId}/notes`)
      .set('authorization', `Bearer ${two.hostToken}`);
    expect(res.status).toBe(403);
  });

  it('returns 404 when reading or writing notes for a deleted room', async () => {
    const { roomId, hostToken } = await roomWithHost();
    await ctx.prisma.room.delete({ where: { id: roomId } });

    const getRes = await request(ctx.server)
      .get(`/rooms/${roomId}/notes`)
      .set('authorization', `Bearer ${hostToken}`);
    expect(getRes.status).toBe(404);

    const putRes = await request(ctx.server)
      .put(`/rooms/${roomId}/notes`)
      .set('authorization', `Bearer ${hostToken}`)
      .send({ content: 'ghost' });
    expect(putRes.status).toBe(404);
  });
});
