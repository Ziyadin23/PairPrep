import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestContext } from './helpers';

let ctx: TestContext;

beforeAll(async () => {
  ctx = await startApp();
});
afterAll(async () => {
  await ctx.app.close();
});

describe('GET /health', () => {
  it('reports database and redis status', async () => {
    const res = await request(ctx.server).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'ok', redis: 'ok' });
    expect(['ok', 'down']).toContain(res.body.piston);
  });

  it('has a liveness probe', async () => {
    const res = await request(ctx.server).get('/health/live');
    expect(res.body).toEqual({ status: 'ok' });
  });
});
