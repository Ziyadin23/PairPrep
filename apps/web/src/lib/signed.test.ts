import { ed25519 } from '@noble/curves/ed25519.js';
import { describe, expect, it } from 'vitest';
import { verifyWithKey } from './signed';

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const secretKey = ed25519.utils.randomSecretKey();
const publicKey = ed25519.getPublicKey(secretKey);

function signed(data: object) {
  const payload = JSON.stringify(data);
  const signature = toBase64Url(ed25519.sign(new TextEncoder().encode(payload), secretKey));
  return { payload, signature };
}

describe('verifyWithKey', () => {
  it('returns the payload when the signature is valid', () => {
    expect(verifyWithKey(signed({ passed: 13, total: 13 }), publicKey)).toEqual({
      passed: 13,
      total: 13,
    });
  });

  it('rejects an edited payload', () => {
    const s = signed({ passed: 1, total: 13 });
    const forged = { ...s, payload: s.payload.replace('"passed":1', '"passed":13') };
    expect(verifyWithKey(forged, publicKey)).toBeNull();
  });

  it('rejects a signature from another key', () => {
    const other = ed25519.getPublicKey(ed25519.utils.randomSecretKey());
    expect(verifyWithKey(signed({ a: 1 }), other)).toBeNull();
  });

  it('rejects missing or malformed values without throwing', () => {
    expect(verifyWithKey(undefined, publicKey)).toBeNull();
    expect(verifyWithKey({ payload: '{}' }, publicKey)).toBeNull();
    expect(verifyWithKey({ payload: '{}', signature: '!!!' }, publicKey)).toBeNull();
    expect(
      verifyWithKey({ kind: 'test', result: { passed: 13, total: 13 } }, publicKey),
    ).toBeNull();
  });
});
