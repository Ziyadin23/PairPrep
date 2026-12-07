'use client';

import type { JoinRoomResponse } from '@pairprep/shared';
import { useEffect, useState } from 'react';
import { type CollabSession, createCollabSession } from './collab';

/** Opens the room's shared document for the lifetime of the component. */
export function useCollab(
  roomId: string,
  session: JoinRoomResponse,
  onUnauthorized: () => void,
): CollabSession | null {
  const [collab, setCollab] = useState<CollabSession | null>(null);
  const { token, participant } = session;

  useEffect(() => {
    const c = createCollabSession({
      roomId,
      token,
      user: {
        id: participant.id,
        name: participant.name,
        color: participant.color,
        role: participant.role,
      },
      onUnauthorized,
    });
    setCollab(c);
    return () => {
      c.destroy();
      setCollab(null);
    };
    // onUnauthorized is intentionally not a dependency: reconnecting on every render would be wrong.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, token, participant.id, participant.name, participant.color, participant.role]);

  return collab;
}
