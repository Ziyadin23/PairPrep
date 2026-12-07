'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Awareness } from 'y-protocols/awareness';
import type { WebsocketProvider } from 'y-websocket';
import type * as Y from 'yjs';
import type { PresenceUser } from './collab';

/** Reads one key of a Y.Map and re-renders when it changes. */
export function useYMapValue<T>(map: Y.Map<unknown>, key: string): T | undefined {
  return useSyncExternalStore(
    (onChange) => {
      const handler = (event: Y.YMapEvent<unknown>) => {
        if (event.keysChanged.has(key)) onChange();
      };
      map.observe(handler);
      return () => map.unobserve(handler);
    },
    () => map.get(key) as T | undefined,
    () => undefined,
  );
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

/** Everyone currently in the room, according to awareness. */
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
      setPeers(list);
    };
    update();
    awareness.on('change', update);
    return () => awareness.off('change', update);
  }, [awareness]);
  return peers;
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
