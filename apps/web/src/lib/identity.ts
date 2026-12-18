import type { JoinRoomResponse } from '@pairprep/shared';
import { serverNow } from './serverClock';

/**
 * Everything PairPrep remembers about you lives in this browser's localStorage:
 * your display name, host keys for rooms you created, and your current tokens.
 */
const NAME_KEY = 'pairprep:name';
const hostKeyKey = (roomId: string) => `pairprep:host:${roomId}`;
const sessionKey = (roomId: string) => `pairprep:session:${roomId}`;

function storage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function safeGet(key: string): string | null {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    storage()?.setItem(key, value);
  } catch {
    // Private browsing or full quota: keep working in memory.
  }
}

function safeRemove(key: string): void {
  try {
    storage()?.removeItem(key);
  } catch {
    // Ignore storage errors.
  }
}

export function getDisplayName(): string {
  return safeGet(NAME_KEY) ?? '';
}

export function setDisplayName(name: string): void {
  safeSet(NAME_KEY, name);
}

export function getHostKey(roomId: string): string | undefined {
  return safeGet(hostKeyKey(roomId)) ?? undefined;
}

export function setHostKey(roomId: string, hostKey: string): void {
  safeSet(hostKeyKey(roomId), hostKey);
}

export function clearHostKey(roomId: string): void {
  safeRemove(hostKeyKey(roomId));
}

/** Returns the stored session if it is still valid for at least a minute. */
export function getSession(roomId: string): JoinRoomResponse | null {
  const raw = safeGet(sessionKey(roomId));
  if (!raw) return null;
  try {
    const session = JSON.parse(raw) as JoinRoomResponse;
    if (new Date(session.expiresAt).getTime() - serverNow() < 60_000) return null;
    return session;
  } catch {
    return null;
  }
}

export function setSession(roomId: string, session: JoinRoomResponse): void {
  safeSet(sessionKey(roomId), JSON.stringify(session));
}

export function clearSession(roomId: string): void {
  safeRemove(sessionKey(roomId));
}
