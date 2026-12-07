import { beforeEach, describe, expect, it } from 'vitest';
import { getSession, setSession } from './identity';

class MemoryStorage {
  private data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

beforeEach(() => {
  (globalThis as unknown as { window: unknown }).window = { localStorage: new MemoryStorage() };
});

const session = (expiresInMs: number) => ({
  token: 't',
  participant: { id: 'p', name: 'Ada', color: '#000000', role: 'guest' as const },
  expiresAt: new Date(Date.now() + expiresInMs).toISOString(),
});

describe('stored sessions', () => {
  it('returns a session that is still valid', () => {
    setSession('room', session(60 * 60_000));
    expect(getSession('room')?.participant.name).toBe('Ada');
  });

  it('drops a session that is about to expire', () => {
    setSession('room', session(30_000));
    expect(getSession('room')).toBeNull();
  });
});
