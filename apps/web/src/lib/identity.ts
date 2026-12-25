import { isRoomId, type JoinRoomResponse, type RoomInfo } from '@pairprep/shared';
import { serverNow } from './serverClock';

/**
 * Everything PairPrep remembers about you lives in this browser's localStorage:
 * your display name, host keys for rooms you created, your current tokens, and
 * the rooms you opened last.
 */
const NAME_KEY = 'pairprep:name';
const RECENT_KEY = 'pairprep:recent';
const MAX_RECENT_ROOMS = 5;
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

export interface RecentRoom {
  id: string;
  name: string;
  /** When this browser last opened the room (ms since the epoch, local clock). */
  openedAt: number;
}

const isRecentRoom = (value: unknown): value is RecentRoom => {
  const r = value as Partial<RecentRoom> | null;
  return (
    !!r &&
    typeof r.id === 'string' &&
    isRoomId(r.id) &&
    typeof r.name === 'string' &&
    typeof r.openedAt === 'number'
  );
};

/** The rooms opened last in this browser, newest first. */
export function getRecentRooms(): RecentRoom[] {
  try {
    const saved: unknown = JSON.parse(safeGet(RECENT_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter(isRecentRoom) : [];
  } catch {
    return [];
  }
}

export function rememberRoom({ id, name }: Pick<RoomInfo, 'id' | 'name'>): void {
  const others = getRecentRooms().filter((r) => r.id !== id);
  const rooms = [{ id, name, openedAt: Date.now() }, ...others].slice(0, MAX_RECENT_ROOMS);
  safeSet(RECENT_KEY, JSON.stringify(rooms));
}

/** Takes a room off the list. The room itself, and your host key for it, stay. */
export function forgetRoom(roomId: string): void {
  const rooms = getRecentRooms();
  const kept = rooms.filter((r) => r.id !== roomId);
  if (kept.length !== rooms.length) safeSet(RECENT_KEY, JSON.stringify(kept));
}
