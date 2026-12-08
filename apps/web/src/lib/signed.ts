import { ed25519 } from '@noble/curves/ed25519.js';
import type { SignedPayload } from '@pairprep/shared';
import { api } from './api';

/**
 * Checks payloads signed by the API. Anyone in a room can write to the shared
 * document, so results and hints are shown only if their signature is valid.
 * Uses a pure-JS Ed25519 implementation because WebCrypto is missing on plain
 * HTTP pages (for example a room opened at http://192.168.x.x).
 */

function fromBase64Url(text: string): Uint8Array {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

/** Returns the parsed payload if the signature is valid for `publicKey`, else null. */
export function verifyWithKey<T>(signed: unknown, publicKey: Uint8Array): T | null {
  if (!signed || typeof signed !== 'object') return null;
  const { payload, signature } = signed as Partial<SignedPayload>;
  if (typeof payload !== 'string' || typeof signature !== 'string') return null;
  try {
    const ok = ed25519.verify(
      fromBase64Url(signature),
      new TextEncoder().encode(payload),
      publicKey,
      { zip215: false },
    );
    return ok ? (JSON.parse(payload) as T) : null;
  } catch {
    return null;
  }
}

let keyPromise: Promise<Uint8Array> | null = null;

function signingKey(): Promise<Uint8Array> {
  keyPromise ??= api.getSigningKey().then(
    (k) => fromBase64Url(k.publicKey),
    (err: unknown) => {
      keyPromise = null; // try again next time
      throw err;
    },
  );
  return keyPromise;
}

const cache = new Map<string, unknown>();

/**
 * Verifies a signed payload with the API's key. Resolves to the payload, or
 * null if the signature is missing or wrong. Rejects only if the key could
 * not be fetched.
 */
export async function verifySigned<T>(signed: unknown): Promise<T | null> {
  const signature = (signed as Partial<SignedPayload> | null)?.signature;
  if (typeof signature === 'string' && cache.has(signature))
    return cache.get(signature) as T | null;
  const value = verifyWithKey<T>(signed, await signingKey());
  if (typeof signature === 'string') cache.set(signature, value);
  return value;
}
