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

describe('GET /time', () => {
  it("returns the server's clock and is not cached", async () => {
    const before = Date.now();
    const res = await request(ctx.server).get('/time');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.now).toBeGreaterThanOrEqual(before);
    expect(res.body.now).toBeLessThanOrEqual(Date.now());
  });
});
