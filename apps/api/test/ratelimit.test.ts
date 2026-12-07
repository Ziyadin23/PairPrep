import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RateLimitService } from '../src/ratelimit/ratelimit.service';
import { resetState, startApp, type TestContext } from './helpers';

let ctx: TestContext;
let limiter: RateLimitService;

beforeAll(async () => {
  ctx = await startApp();
  limiter = ctx.app.get(RateLimitService);
});
afterAll(async () => {
  await ctx.app.close();
});
beforeEach(async () => {
  await resetState(ctx);
});

describe('token bucket', () => {
  it('allows a burst up to capacity, then rejects with a retry delay', async () => {
    const bucket = { key: 'test:a', capacity: 3, refillPerSecond: 1 };
    for (let i = 0; i < 3; i++) expect((await limiter.take([bucket])).allowed).toBe(true);
    const rejected = await limiter.take([bucket]);
    expect(rejected.allowed).toBe(false);
    expect(rejected.retryAfterMs).toBeGreaterThan(0);
    expect(rejected.retryAfterMs).toBeLessThanOrEqual(1000);
  });

  it('refills over time', async () => {
    const bucket = { key: 'test:b', capacity: 1, refillPerSecond: 20 };
    expect((await limiter.take([bucket])).allowed).toBe(true);
    expect((await limiter.take([bucket])).allowed).toBe(false);
    await new Promise((r) => setTimeout(r, 120));
    expect((await limiter.take([bucket])).allowed).toBe(true);
  });

  it('takes from all buckets or none', async () => {
    const small = { key: 'test:small', capacity: 1, refillPerSecond: 0.01 };
    const large = { key: 'test:large', capacity: 5, refillPerSecond: 0.01 };
    expect((await limiter.take([small, large])).allowed).toBe(true);
    // `small` is empty now, so this call must not take a token from `large`.
    expect((await limiter.take([small, large])).allowed).toBe(false);
    const tokens = Number(await ctx.redis.hget('ratelimit:test:large', 'tokens'));
    expect(tokens).toBeGreaterThanOrEqual(4);
    expect(tokens).toBeLessThan(4.1);
  });
});
