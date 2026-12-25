'use client';

import { isRoomId, type JoinRoomResponse, LIMITS, type RoomInfo } from '@pairprep/shared';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import {
  clearHostKey,
  clearSession,
  forgetRoom,
  getDisplayName,
  getHostKey,
  getSession,
  rememberRoom,
  setDisplayName,
  setSession,
} from '@/lib/identity';
import { pause, retryTransient } from '@/lib/retry';
import { Button, ErrorText, TextField } from '../ui';

type State =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'error'; message: string }
  | { kind: 'needs-name'; room: RoomInfo; previous?: JoinRoomResponse }
  | { kind: 'joined'; room: RoomInfo; session: JoinRoomResponse };

/** Shortest time between two automatic rejoins, in case the server rejects new tokens too. */
const MIN_REJOIN_INTERVAL_MS = 10_000;

export interface RoomSession {
  room: RoomInfo;
  session: JoinRoomResponse;
  /** Leave and pick a new display name. */
  rename: () => void;
  /**
   * Get a fresh token with the same name, for example after the old one
   * expired. Keeps trying while the server cannot be reached.
   */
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
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Keep the list of recent rooms on the landing page up to date.
  const openRoom = state.kind === 'joined' ? state.room : null;
  const isMissing = state.kind === 'missing';
  useEffect(() => {
    if (openRoom) rememberRoom(openRoom);
    else if (isMissing) forgetRoom(roomId);
  }, [openRoom, isMissing, roomId]);

  /** The rejoin in progress, if any: several requests can find out at once that a token expired. */
  const rejoining = useRef<AbortController | null>(null);
  const lastRejoinAt = useRef(-Infinity);
  const stopRejoining = useCallback(() => {
    rejoining.current?.abort();
    rejoining.current = null;
  }, []);
  useEffect(() => stopRejoining, [roomId, stopRejoining]);

  const requestSession = useCallback(
    async (displayName: string): Promise<JoinRoomResponse> => {
      const hostKey = getHostKey(roomId);
      try {
        return await api.joinRoom(roomId, displayName, hostKey);
      } catch (err) {
        // Recover cleanly if a corrupted/stale hostKey in localStorage triggers 403.
        if (hostKey && err instanceof ApiError && err.status === 403) {
          clearHostKey(roomId);
          return api.joinRoom(roomId, displayName, undefined);
        }
        throw err;
      }
    },
    [roomId],
  );

  const enter = useCallback(
    (room: RoomInfo, session: JoinRoomResponse) => {
      setDisplayName(session.participant.name);
      setSession(roomId, session);
      setState({ kind: 'joined', room, session });
    },
    [roomId],
  );

  const join = useCallback(
    async (room: RoomInfo, displayName: string) => enter(room, await requestSession(displayName)),
    [enter, requestSession],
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

  const rename = useCallback(() => {
    const cur = stateRef.current;
    if (cur.kind !== 'joined') return;
    stopRejoining();
    clearSession(roomId);
    setState({ kind: 'needs-name', room: cur.room, previous: cur.session });
  }, [roomId, stopRejoining]);

  const rejoin = useCallback(() => {
    const cur = stateRef.current;
    if (cur.kind !== 'joined' || rejoining.current) return;
    const controller = new AbortController();
    rejoining.current = controller;
    clearSession(roomId);
    // The workspace stays open meanwhile: edits are kept locally and sync afterwards.
    const wait = lastRejoinAt.current + MIN_REJOIN_INTERVAL_MS - performance.now();
    (wait > 0 ? pause(wait, controller.signal) : Promise.resolve())
      .then(() => {
        controller.signal.throwIfAborted();
        return retryTransient(
          () => requestSession(cur.session.participant.name),
          controller.signal,
        );
      })
      .then(
        (session) => {
          if (controller.signal.aborted) return;
          lastRejoinAt.current = performance.now();
          enter(cur.room, session);
        },
        (err: unknown) => {
          if (controller.signal.aborted) return;
          if (err instanceof ApiError && err.status === 404) setState({ kind: 'missing' });
          else setState({ kind: 'needs-name', room: cur.room });
        },
      )
      .finally(() => {
        if (rejoining.current === controller) rejoining.current = null;
      });
  }, [roomId, enter, requestSession]);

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
    return (
      <NameForm
        room={state.room}
        onSubmit={(name) => join(state.room, name)}
        onCancel={
          state.previous
            ? () => {
                setSession(roomId, state.previous!);
                setState({ kind: 'joined', room: state.room, session: state.previous! });
              }
            : undefined
        }
      />
    );
  }
  return children({
    room: state.room,
    session: state.session,
    rename,
    rejoin,
  });
}

function NameForm({
  room,
  onSubmit,
  onCancel,
}: {
  room: RoomInfo;
  onSubmit: (name: string) => Promise<void>;
  onCancel?: () => void;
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
          required
          autoComplete="nickname"
          maxLength={LIMITS.displayNameMax}
          value={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'join-name-error' : undefined}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError('');
          }}
        />
        <ErrorText id="join-name-error">{error}</ErrorText>
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={busy} className="flex-1">
            {busy ? 'Joining…' : 'Join room'}
          </Button>
          {onCancel && (
            <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
          )}
        </div>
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
