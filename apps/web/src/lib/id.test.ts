import { afterEach, describe, expect, it, vi } from 'vitest';
import { randomId } from './id';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('randomId', () => {
  it('uses crypto.randomUUID when it exists', () => {
    expect(randomId()).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('falls back to getRandomValues outside a secure context', () => {
    const real = globalThis.crypto;
    // Outside HTTPS and localhost, browsers expose getRandomValues but not randomUUID.
    vi.stubGlobal('crypto', { getRandomValues: real.getRandomValues.bind(real) });
    const a = randomId();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(randomId()).not.toBe(a);
  });
});
