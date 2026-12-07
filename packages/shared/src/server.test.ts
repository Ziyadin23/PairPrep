import { describe, expect, it } from 'vitest';
import { safeEqual, sha256Hex, signToken, verifyToken } from './server';
import type { TokenClaims } from './types';

const secret = 'test-secret-that-is-long-enough';
const claims: TokenClaims = {
  rid: 'AbCdEfGhIjKlMnOpQrSt_-',
  pid: 'p1',
  name: 'Ada',
  color: '#f97316',
  role: 'guest',
  exp: Math.floor(Date.now() / 1000) + 60,
};

describe('participant tokens', () => {
  it('round-trips claims', () => {
    expect(verifyToken(signToken(claims, secret), secret)).toEqual(claims);
  });

  it('rejects a token signed with another secret', () => {
    expect(verifyToken(signToken(claims, 'other-secret'), secret)).toBeNull();
  });

  it('rejects a tampered payload', () => {
    const token = signToken(claims, secret);
    const [, sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ ...claims, role: 'host' })).toString('base64url');
    expect(verifyToken(`${forged}.${sig}`, secret)).toBeNull();
  });

  it('rejects an expired token', () => {
    const token = signToken({ ...claims, exp: 1000 }, secret);
    expect(verifyToken(token, secret)).toBeNull();
  });

  it('rejects malformed input', () => {
    expect(verifyToken('', secret)).toBeNull();
    expect(verifyToken('abc', secret)).toBeNull();
    expect(verifyToken('a.b.c', secret)).toBeNull();
  });
});

describe('hashing', () => {
  it('produces a hex sha256 and compares safely', () => {
    const h = sha256Hex('key');
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(safeEqual(h, sha256Hex('key'))).toBe(true);
    expect(safeEqual(h, sha256Hex('other'))).toBe(false);
    expect(safeEqual('a', 'ab')).toBe(false);
  });
});
