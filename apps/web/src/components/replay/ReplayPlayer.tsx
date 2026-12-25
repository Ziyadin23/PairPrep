'use client';

import {
  type HistoryEntry,
  type HistoryPage,
  isRoomId,
  participantTextColor,
  type RoomInfo,
} from '@pairprep/shared';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, apiFetch } from '@/lib/api';
import { ReplayTimeline, stepDelay } from '@/lib/replay';
import { ThemeToggle } from '../ThemeToggle';
import { Button } from '../ui';
import { ReplayEditor } from './ReplayEditor';

const SPEEDS = [1, 2, 4, 8, 16];
/** Replays longer than this are cut off, to keep the page responsive. */
const MAX_ENTRIES = 50_000;

type Load =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; room: RoomInfo; entries: HistoryEntry[]; truncated: boolean };

async function loadHistory(
  roomId: string,
): Promise<{ entries: HistoryEntry[]; truncated: boolean }> {
  const entries: HistoryEntry[] = [];
  let after: string | null = null;
  let truncated = false;
  do {
    const query: string = after ? `?limit=5000&after=${after}` : '?limit=5000';
    const page: HistoryPage = await apiFetch<HistoryPage>(`/rooms/${roomId}/history${query}`);
    entries.push(...page.entries);
    after = page.next;
    if (after && entries.length >= MAX_ENTRIES) {
      truncated = true;
      break;
    }
  } while (after);
  return { entries, truncated };
}

export function ReplayPlayer({ roomId }: { roomId: string }) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isRoomId(roomId)) {
      setLoad({ kind: 'missing' });
      return;
    }
    let cancelled = false;
    setLoad({ kind: 'loading' });
    Promise.all([api.getRoom(roomId), loadHistory(roomId)]).then(
      ([room, { entries, truncated }]) => {
        if (!cancelled) setLoad({ kind: 'ready', room, entries, truncated });
      },
      (err: Error & { status?: number }) => {
        if (!cancelled) {
          setLoad(
            err.status === 404 ? { kind: 'missing' } : { kind: 'error', message: err.message },
          );
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [roomId, attempt]);

  if (load.kind === 'loading') return <Centered>Loading the room’s history…</Centered>;
  if (load.kind === 'missing') {
    return (
      <Centered>
        <h1 className="text-2xl font-bold">This room does not exist</h1>
        <Link href="/" className="font-semibold text-marker-blue hover:underline">
          Create a room
        </Link>
      </Centered>
    );
  }
  if (load.kind === 'error') {
    return (
      <Centered>
        <h1 className="text-2xl font-bold">Could not load replay</h1>
        <p className="text-ink-soft" role="alert">
          {load.message}
        </p>
        <div className="flex items-center gap-3">
          <Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>
            Retry
          </Button>
          <Link href="/" className="text-sm font-semibold text-marker-blue hover:underline">
            Go home
          </Link>
        </div>
      </Centered>
    );
  }
  return <Player room={load.room} entries={load.entries} truncated={load.truncated} />;
}

function Player({
  room,
  entries,
  truncated,
}: {
  room: RoomInfo;
  entries: HistoryEntry[];
  truncated: boolean;
}) {
  const timeline = useMemo(() => new ReplayTimeline(entries), [entries]);
  useEffect(() => () => timeline.destroy(), [timeline]);

  const [step, setStep] = useState(timeline.length);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(4);
  const [showMobileChat, setShowMobileChat] = useState(false);
  const chatListRef = useRef<HTMLOListElement>(null);
  const frame = useMemo(() => timeline.frameAt(step), [timeline, step]);

  useEffect(() => {
    chatListRef.current?.scrollTo({ top: chatListRef.current.scrollHeight });
  }, [frame.chat.length]);

  useEffect(() => {
    if (!playing) return;
    if (step >= timeline.length) {
      setPlaying(false);
      return;
    }
    const delay =
      step === 0 ? 300 : stepDelay(timeline.timeAt(step), timeline.timeAt(step + 1), speed);
    const id = window.setTimeout(() => setStep((s) => s + 1), delay);
    return () => window.clearTimeout(id);
  }, [playing, step, speed, timeline]);

  const play = useCallback(() => {
    if (step >= timeline.length) setStep(0);
    setPlaying(true);
  }, [step, timeline.length]);

  // Keyboard playback shortcuts: Space to play/pause, Left/Right arrows to step.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Leave browser shortcuts such as Alt+Left (back) alone.
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (playing) setPlaying(false);
        else play();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPlaying(false);
        setStep((s) => Math.max(0, s - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPlaying(false);
        setStep((s) => Math.min(timeline.length, s + 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playing, play, timeline.length]);

  const start = timeline.timeAt(0);
  const elapsed = timeline.timeAt(step) - start;
  const total = timeline.timeAt(timeline.length) - start;

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-board-edge bg-surface px-4 py-2">
        <Link href="/" className="font-bold tracking-tight">
          PairPrep
        </Link>
        <h1 className="min-w-0 truncate text-[15px] font-medium text-ink-soft">
          Replay of {room.name}
        </h1>
        {frame.problemSlug && (
          <span className="rounded bg-board px-2 py-0.5 font-mono text-xs text-ink-soft">
            {frame.problemSlug}
          </span>
        )}
        <div className="ml-auto flex items-center gap-3">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setShowMobileChat((v) => !v)}
            className="text-sm font-medium text-ink-soft hover:text-ink md:hidden"
            aria-pressed={showMobileChat}
          >
            {showMobileChat ? 'Hide chat' : `Chat (${frame.chat.length})`}
          </button>
          <Link
            href={`/r/${room.id}`}
            className="text-sm font-medium text-marker-blue hover:underline"
          >
            Open the room
          </Link>
        </div>
      </header>

      {truncated && (
        <p
          role="status"
          className="border-b border-amber-500/30 bg-amber-50 px-4 py-1.5 text-xs text-amber-950 dark:bg-amber-950/40 dark:text-amber-100"
        >
          Showing the first {MAX_ENTRIES.toLocaleString()} history steps to keep replay responsive.
        </p>
      )}

      {timeline.length === 0 ? (
        <Centered>
          <p className="text-ink-soft">Nothing has been written in this room yet.</p>
        </Centered>
      ) : (
        <>
          <div className="relative flex min-h-0 flex-1">
            <main className="min-w-0 flex-1 bg-panel">
              <ReplayEditor text={frame.code} language={frame.language} />
            </main>
            <aside
              className={`${showMobileChat ? 'absolute inset-y-0 right-0 z-10 flex shadow-xl' : 'hidden'} w-80 max-w-[85vw] shrink-0 flex-col border-l border-board-edge bg-board md:static md:flex md:shadow-none`}
              aria-label="Chat at this point"
            >
              <div className="flex items-center justify-between border-b border-board-edge px-3 py-2 text-sm font-medium text-ink-soft">
                <span>Chat up to this point</span>
                <button
                  type="button"
                  onClick={() => setShowMobileChat(false)}
                  className="text-base leading-none hover:text-ink md:hidden"
                  aria-label="Close replay chat"
                >
                  ×
                </button>
              </div>
              <ol
                ref={chatListRef}
                className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 text-sm"
                data-testid="replay-chat"
              >
                {frame.chat.length === 0 && <li className="text-ink-faint">No messages yet.</li>}
                {frame.chat.map((m, idx) => (
                  <li key={typeof m.id === 'string' ? m.id : `chat-${idx}`}>
                    <span
                      className="font-semibold dark:brightness-150"
                      style={{
                        color: participantTextColor(typeof m.color === 'string' ? m.color : ''),
                      }}
                    >
                      {m.name}
                    </span>{' '}
                    <span className="break-words whitespace-pre-wrap">{m.text}</span>
                  </li>
                ))}
              </ol>
            </aside>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-board-edge bg-surface px-4 py-3">
            <button
              type="button"
              onClick={playing ? () => setPlaying(false) : play}
              className="h-9 min-w-20 rounded-md bg-marker-blue px-4 text-sm font-semibold text-white hover:bg-marker-blue-dark"
              data-testid="replay-toggle"
            >
              {playing ? 'Pause' : step >= timeline.length ? 'Replay' : 'Play'}
            </button>
            <div className="flex items-center gap-1" role="group" aria-label="Playback speed">
              {SPEEDS.map((s) => (
                <button
                  type="button"
                  key={s}
                  onClick={() => setSpeed(s)}
                  aria-pressed={speed === s}
                  className={`h-8 rounded px-2 text-sm tabular-nums ${
                    speed === s ? 'bg-ink text-board' : 'text-ink-soft hover:bg-board'
                  }`}
                >
                  {s}×
                </button>
              ))}
            </div>
            <label className="flex min-w-48 flex-1 items-center gap-3">
              <span className="sr-only">Position in the replay</span>
              <input
                type="range"
                min={0}
                max={timeline.length}
                value={step}
                onChange={(e) => {
                  setPlaying(false);
                  setStep(Number(e.target.value));
                }}
                className="w-full accent-marker-blue"
                data-testid="replay-scrubber"
              />
            </label>
            <span className="text-sm text-ink-soft tabular-nums" data-testid="replay-position">
              {clock(elapsed)} / {clock(total)}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function clock(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-24 text-center">
      {children}
    </div>
  );
}
