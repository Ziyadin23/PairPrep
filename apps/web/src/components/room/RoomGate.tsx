'use client';

import { isRoomId, type JoinRoomResponse, LIMITS, type RoomInfo } from '@pairprep/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import {
  clearSession,
  getDisplayName,
  getHostKey,
  getSession,
  setDisplayName,
  setSession,
} from '@/lib/identity';
import { Button, ErrorText, TextField } from '../ui';

type State =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'error'; message: string }
  | { kind: 'needs-name'; room: RoomInfo }
  | { kind: 'joined'; room: RoomInfo; session: JoinRoomResponse };

export interface RoomSession {
  room: RoomInfo;
  session: JoinRoomResponse;
  /** Leave and pick a new display name. */
  rename: () => void;
  /** Get a fresh token with the same name, for example after the old one expired. */
  rejoin: () => void;
}

/**
 * Loads the room, asks for a display name if there isn't one yet, joins, and
 * then renders its children with the session.
 */
export function RoomGate({
  roomId,
  children,
}: {
  roomId: string;
  children: (session: RoomSession) => React.ReactNode;
}) {
  const [state, setState] = useState<State>({ kind: 'loading' });

  const join = useCallback(
    async (room: RoomInfo, displayName: string) => {
      const session = await api.joinRoom(roomId, displayName, getHostKey(roomId));
      setDisplayName(displayName);
      setSession(roomId, session);
      setState({ kind: 'joined', room, session });
    },
    [roomId],
  );

  useEffect(() => {
    if (!isRoomId(roomId)) {
      setState({ kind: 'missing' });
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const room = await api.getRoom(roomId);
        if (cancelled) return;
        const existing = getSession(roomId);
        if (existing) return setState({ kind: 'joined', room, session: existing });
        const name = getDisplayName();
        if (name) await join(room, name);
        else setState({ kind: 'needs-name', room });
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) setState({ kind: 'missing' });
        else setState({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [roomId, join]);

  if (state.kind === 'loading') {
    return <CenteredNote>Opening room…</CenteredNote>;
  }
  if (state.kind === 'missing') {
    return (
      <CenteredNote>
        <h1 className="text-2xl font-bold">This room does not exist</h1>
        <p className="text-ink-soft">Check the link, or start a new room.</p>
        <Link href="/" className="font-semibold text-marker-blue hover:underline">
          Create a room
        </Link>
      </CenteredNote>
    );
  }
  if (state.kind === 'error') {
    return (
      <CenteredNote>
        <h1 className="text-2xl font-bold">Could not open the room</h1>
        <p className="text-ink-soft">{state.message}</p>
        <Button variant="secondary" onClick={() => window.location.reload()}>
          Try again
        </Button>
      </CenteredNote>
    );
  }
  if (state.kind === 'needs-name') {
    return <NameForm room={state.room} onSubmit={(name) => join(state.room, name)} />;
  }
  return children({
    room: state.room,
    session: state.session,
    rename: () => {
      clearSession(roomId);
      setState({ kind: 'needs-name', room: state.room });
    },
    rejoin: () => {
      clearSession(roomId);
      join(state.room, state.session.participant.name).catch(() =>
        setState({ kind: 'needs-name', room: state.room }),
      );
    },
  });
}

function NameForm({
  room,
  onSubmit,
}: {
  room: RoomInfo;
  onSubmit: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(getDisplayName());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError('Enter a display name.');
    setBusy(true);
    setError('');
    try {
      await onSubmit(name.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join. Try again.');
      setBusy(false);
    }
  }

  return (
    <CenteredNote>
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-5 text-left">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-ink-soft">You are joining</p>
          <h1 className="text-2xl font-bold">{room.name}</h1>
        </div>
        <TextField
          id="join-name"
          label="Your display name"
          autoFocus
          autoComplete="nickname"
          maxLength={LIMITS.displayNameMax}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>
          {busy ? 'Joining…' : 'Join room'}
        </Button>
      </form>
    </CenteredNote>
  );
}

function CenteredNote({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
      {children}
    </main>
  );
}
