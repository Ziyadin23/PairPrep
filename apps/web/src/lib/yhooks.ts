'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { Awareness } from 'y-protocols/awareness';
import type { WebsocketProvider } from 'y-websocket';
import type * as Y from 'yjs';
import type { PresenceUser } from './collab';
import { sha256Hex } from './signed';

const getServerSnapshot = () => undefined;

/** Reads one key of a Y.Map and re-renders only when that key changes. */
export function useYMapValue<T>(map: Y.Map<unknown>, key: string): T | undefined {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const handler = (event: Y.YMapEvent<unknown>) => {
        if (event.keysChanged.has(key)) onChange();
      };
      map.observe(handler);
      return () => map.unobserve(handler);
    },
    [map, key],
  );
  const getSnapshot = useCallback(() => map.get(key) as T | undefined, [map, key]);
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** Reads a whole Y.Array and re-renders when it changes. */
export function useYArray<T>(array: Y.Array<T>): T[] {
  const [items, setItems] = useState<T[]>(() => array.toArray());
  useEffect(() => {
    const update = () => setItems(array.toArray());
    update();
    array.observe(update);
    return () => array.unobserve(update);
  }, [array]);
  return items;
}

export interface Peer {
  clientId: number;
  user: PresenceUser;
  isMe: boolean;
}

function peersEqual(a: Peer[], b: Peer[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!;
    const y = b[i]!;
    if (
      x.clientId !== y.clientId ||
      x.isMe !== y.isMe ||
      x.user.id !== y.user.id ||
      x.user.name !== y.user.name ||
      x.user.color !== y.user.color ||
      x.user.role !== y.user.role
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Everyone currently in the room, according to awareness. Ignores cursor and
 * selection-only awareness changes so keystrokes never re-render the workspace.
 */
export function usePeers(awareness: Awareness): Peer[] {
  const [peers, setPeers] = useState<Peer[]>([]);
  useEffect(() => {
    const update = () => {
      const list: Peer[] = [];
      awareness.getStates().forEach((state, clientId) => {
        const user = (state as { user?: PresenceUser }).user;
        if (user?.name) list.push({ clientId, user, isMe: clientId === awareness.clientID });
      });
      list.sort((a, b) => Number(b.isMe) - Number(a.isMe) || a.clientId - b.clientId);
      setPeers((prev) => (peersEqual(prev, list) ? prev : list));
    };
    update();
    awareness.on('change', update);
    return () => awareness.off('change', update);
  }, [awareness]);
  return peers;
}

/** Debounced SHA-256 hash of a Y.Text buffer, active only when needed. */
export function useYTextHash(text: Y.Text, active: boolean): string | null {
  const [hash, setHash] = useState<string | null>(() =>
    active ? sha256Hex(text.toString()) : null,
  );
  useEffect(() => {
    if (!active) {
      setHash(null);
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const compute = () => setHash(sha256Hex(text.toString()));
    compute();
    const onChange = () => {
      clearTimeout(timer);
      timer = setTimeout(compute, 250);
    };
    text.observe(onChange);
    return () => {
      clearTimeout(timer);
      text.unobserve(onChange);
    };
  }, [text, active]);
  return hash;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

function statusOf(provider: WebsocketProvider): ConnectionStatus {
  if (provider.wsconnected) return 'connected';
  return provider.shouldConnect ? 'connecting' : 'disconnected';
}

export function useConnectionStatus(provider: WebsocketProvider): {
  status: ConnectionStatus;
  synced: boolean;
} {
  const [status, setStatus] = useState<ConnectionStatus>(() => statusOf(provider));
  const [synced, setSynced] = useState(provider.synced);
  useEffect(() => {
    const onStatus = ({ status }: { status: ConnectionStatus }) => setStatus(status);
    const onSync = (isSynced: boolean) => setSynced(isSynced);
    provider.on('status', onStatus);
    provider.on('sync', onSync);
    // The provider may have connected and synced before this effect subscribed.
    setStatus(statusOf(provider));
    setSynced(provider.synced);
    return () => {
      provider.off('status', onStatus);
      provider.off('sync', onSync);
    };
  }, [provider]);
  return { status, synced };
}
