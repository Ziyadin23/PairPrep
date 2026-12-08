import { createPrivateKey, createPublicKey, hkdfSync, type KeyObject, sign } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { SignedPayload } from '@pairprep/shared';
import { APP_CONFIG, type AppConfig } from '../config';

/** DER prefix of a PKCS#8 Ed25519 private key; the 32-byte seed follows it. */
const ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');

/**
 * Signs data that browsers must be able to trust even though it travels
 * through the shared document, which any participant can write to.
 *
 * The Ed25519 key is derived from TOKEN_SECRET, so every API instance signs
 * with the same key and no extra secret is needed. Browsers fetch the public
 * key from `GET /signing-key`.
 */
@Injectable()
export class SigningService {
  private readonly privateKey: KeyObject;
  readonly publicKey: string;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    const seed = Buffer.from(
      hkdfSync('sha256', config.TOKEN_SECRET, 'pairprep', 'result-signing-key/v1', 32),
    );
    this.privateKey = createPrivateKey({
      key: Buffer.concat([ED25519_PKCS8_PREFIX, seed]),
      format: 'der',
      type: 'pkcs8',
    });
    const jwk = createPublicKey(this.privateKey).export({ format: 'jwk' });
    this.publicKey = jwk.x!;
  }

  /** Serialises `data` as JSON and signs exactly that text. */
  sign(data: object): SignedPayload {
    const payload = JSON.stringify(data);
    const signature = sign(null, Buffer.from(payload), this.privateKey).toString('base64url');
    return { payload, signature };
  }
}
