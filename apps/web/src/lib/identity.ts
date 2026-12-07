import type { JoinRoomResponse } from '@pairprep/shared';

/**
 * Everything PairPrep remembers about you lives in this browser's localStorage:
 * your display name, host keys for rooms you created, and your current tokens.
 */
const NAME_KEY = 'pairprep:name';
const hostKeyKey = (roomId: string) => `pairprep:host:${roomId}`;
const sessionKey = (roomId: string) => `pairprep:session:${roomId}`;

function storage(): Storage | null {
  return typeof window === 'undefined' ? null : window.localStorage;
}

export function getDisplayName(): string {
  return storage()?.getItem(NAME_KEY) ?? '';
}

export function setDisplayName(name: string): void {
  storage()?.setItem(NAME_KEY, name);
}

export function getHostKey(roomId: string): string | undefined {
  return storage()?.getItem(hostKeyKey(roomId)) ?? undefined;
}

export function setHostKey(roomId: string, hostKey: string): void {
  storage()?.setItem(hostKeyKey(roomId), hostKey);
}

/** Returns the stored session if it is still valid for at least a minute. */
export function getSession(roomId: string): JoinRoomResponse | null {
  const raw = storage()?.getItem(sessionKey(roomId));
  if (!raw) return null;
  try {
    const session = JSON.parse(raw) as JoinRoomResponse;
    if (new Date(session.expiresAt).getTime() - Date.now() < 60_000) return null;
    return session;
  } catch {
    return null;
  }
}

export function setSession(roomId: string, session: JoinRoomResponse): void {
  storage()?.setItem(sessionKey(roomId), JSON.stringify(session));
}

export function clearSession(roomId: string): void {
  storage()?.removeItem(sessionKey(roomId));
}
