import { beforeEach, describe, expect, it } from 'vitest';
import { forgetRoom, getRecentRooms, getSession, rememberRoom, setSession } from './identity';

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

describe('recent rooms', () => {
  const room = (n: number) => ({ id: `${'a'.repeat(21)}${n}`, name: `Room ${n}` });
  const names = () => getRecentRooms().map((r) => r.name);

  it('lists the last five rooms, newest first, each once', () => {
    [1, 2, 3, 4, 5, 6, 3].forEach((n) => rememberRoom(room(n)));
    expect(names()).toEqual(['Room 3', 'Room 6', 'Room 5', 'Room 4', 'Room 2']);
  });

  it('forgets a room', () => {
    [1, 2].forEach((n) => rememberRoom(room(n)));
    forgetRoom(room(2).id);
    expect(names()).toEqual(['Room 1']);
  });

  it('ignores damaged storage', () => {
    window.localStorage.setItem('pairprep:recent', '{not json');
    expect(getRecentRooms()).toEqual([]);
    window.localStorage.setItem(
      'pairprep:recent',
      JSON.stringify([
        null,
        { id: '../evil', name: 'x', openedAt: 1 },
        { ...room(1), openedAt: 1 },
      ]),
    );
    expect(names()).toEqual(['Room 1']);
  });
});
