'use client';

import type { JoinRoomResponse } from '@pairprep/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type CollabSession, createCollabSession, type RoomCloseReason } from './collab';

export interface CollabHandle {
  collab: CollabSession | null;
  closeReason: RoomCloseReason | null;
  retry: () => void;
}

/**
 * Opens the room's shared document once per `roomId`. Token refreshes and
 * display-name updates reconnect the WebSocket in place without destroying the
 * Y.Doc, IndexedDB cache, or Monaco instance.
 */
export function useCollab(
  roomId: string,
  session: JoinRoomResponse,
  onUnauthorized: () => void,
): CollabHandle {
  const [collab, setCollab] = useState<CollabSession | null>(null);
  const [closeReason, setCloseReason] = useState<RoomCloseReason | null>(null);

  const onUnauthorizedRef = useRef(onUnauthorized);
  useEffect(() => {
    onUnauthorizedRef.current = onUnauthorized;
  }, [onUnauthorized]);

  const initialSessionRef = useRef(session);
  const currentRef = useRef<CollabSession | null>(null);
  const lastAppliedRef = useRef<{ token: string; key: string } | null>(null);

  useEffect(() => {
    const initial = initialSessionRef.current;
    const user = {
      id: initial.participant.id,
      name: initial.participant.name,
      color: initial.participant.color,
      role: initial.participant.role,
    };
    setCloseReason(null);
    const c = createCollabSession({
      roomId,
      token: initial.token,
      user,
      onUnauthorized: () => onUnauthorizedRef.current(),
      onCloseReason: (reason) => setCloseReason(reason),
    });
    // Not on 'connected': the server accepts a connection before it can turn it away.
    const onSync = (synced: boolean) => {
      if (synced) setCloseReason((prev) => (prev === 'full' ? prev : null));
    };
    c.provider.on('sync', onSync);
    currentRef.current = c;
    lastAppliedRef.current = {
      token: initial.token,
      key: `${user.id}:${user.name}:${user.color}:${user.role}`,
    };
    setCollab(c);
    return () => {
      c.provider.off('sync', onSync);
      currentRef.current = null;
      lastAppliedRef.current = null;
      c.destroy();
      setCollab(null);
    };
  }, [roomId]);

  // Apply subsequent token refreshes or profile changes in place.
  const { token, participant } = session;
  useEffect(() => {
    initialSessionRef.current = session;
    const c = currentRef.current;
    if (!c) return;
    const key = `${participant.id}:${participant.name}:${participant.color}:${participant.role}`;
    const last = lastAppliedRef.current;
    if (last && last.token === token && last.key === key) return;
    lastAppliedRef.current = { token, key };
    c.updateSession(token, {
      id: participant.id,
      name: participant.name,
      color: participant.color,
      role: participant.role,
    });
  }, [session, token, participant.id, participant.name, participant.color, participant.role]);

  const retry = useCallback(() => {
    setCloseReason(null);
    currentRef.current?.reconnect();
  }, []);

  return { collab, closeReason, retry };
}
