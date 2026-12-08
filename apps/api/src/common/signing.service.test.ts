import { createPublicKey, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { AppConfig } from '../config';
import { SigningService } from './signing.service';

const service = (secret: string) => new SigningService({ TOKEN_SECRET: secret } as AppConfig);

function check(publicKey: string, payload: string, signature: string): boolean {
  const key = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: publicKey }, format: 'jwk' });
  return verify(null, Buffer.from(payload), key, Buffer.from(signature, 'base64url'));
}

describe('SigningService', () => {
  it('signs the exact JSON text it returns', () => {
    const s = service('unit-test-secret-0123456789');
    const signed = s.sign({ hello: 'world', n: 1 });
    expect(JSON.parse(signed.payload)).toEqual({ hello: 'world', n: 1 });
    expect(check(s.publicKey, signed.payload, signed.signature)).toBe(true);
  });

  it('rejects a changed payload', () => {
    const s = service('unit-test-secret-0123456789');
    const signed = s.sign({ passed: 1, total: 13 });
    const forged = signed.payload.replace('"passed":1', '"passed":13');
    expect(check(s.publicKey, forged, signed.signature)).toBe(false);
  });

  it('derives the same key from the same secret, and a different one otherwise', () => {
    expect(service('unit-test-secret-0123456789').publicKey).toBe(
      service('unit-test-secret-0123456789').publicKey,
    );
    expect(service('another-secret-0123456789').publicKey).not.toBe(
      service('unit-test-secret-0123456789').publicKey,
    );
  });
});
