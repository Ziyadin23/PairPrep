'use client';

import { type HistoryEntry, type HistoryPage, isRoomId, type RoomInfo } from '@pairprep/shared';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { api, apiFetch } from '@/lib/api';
import { ReplayTimeline, stepDelay } from '@/lib/replay';
import { ReplayEditor } from './ReplayEditor';

const SPEEDS = [1, 2, 4, 8, 16];
/** Replays longer than this are cut off, to keep the page responsive. */
const MAX_ENTRIES = 50_000;

type Load =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; room: RoomInfo; entries: HistoryEntry[] };

async function loadHistory(roomId: string): Promise<HistoryEntry[]> {
  const entries: HistoryEntry[] = [];
  let after: string | null = null;
  do {
    const query: string = after ? `?limit=5000&after=${after}` : '?limit=5000';
    const page: HistoryPage = await apiFetch<HistoryPage>(`/rooms/${roomId}/history${query}`);
    entries.push(...page.entries);
    after = page.next;
  } while (after && entries.length < MAX_ENTRIES);
  return entries;
}

export function ReplayPlayer({ roomId }: { roomId: string }) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' });

  useEffect(() => {
    if (!isRoomId(roomId)) return setLoad({ kind: 'missing' });
    Promise.all([api.getRoom(roomId), loadHistory(roomId)]).then(
      ([room, entries]) => setLoad({ kind: 'ready', room, entries }),
      (err: Error & { status?: number }) =>
        setLoad(err.status === 404 ? { kind: 'missing' } : { kind: 'error', message: err.message }),
    );
  }, [roomId]);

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
  if (load.kind === 'error') return <Centered>{load.message}</Centered>;
  return <Player room={load.room} entries={load.entries} />;
}

function Player({ room, entries }: { room: RoomInfo; entries: HistoryEntry[] }) {
  const timeline = useMemo(() => new ReplayTimeline(entries), [entries]);
  const [step, setStep] = useState(timeline.length);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(4);
  const frame = useMemo(() => timeline.frameAt(step), [timeline, step]);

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

  const play = () => {
    if (step >= timeline.length) setStep(0);
    setPlaying(true);
  };

  const start = timeline.timeAt(0);
  const elapsed = timeline.timeAt(step) - start;
  const total = timeline.timeAt(timeline.length) - start;

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-board-edge bg-white px-4 py-2">
        <Link href="/" className="font-bold tracking-tight">
          PairPrep
        </Link>
        <h1 className="min-w-0 truncate text-[15px] font-medium text-ink-soft">
          Replay of {room.name}
        </h1>
        <Link
          href={`/r/${room.id}`}
          className="ml-auto text-sm font-medium text-marker-blue hover:underline"
        >
          Open the room
        </Link>
      </header>

      {timeline.length === 0 ? (
        <Centered>
          <p className="text-ink-soft">Nothing has been written in this room yet.</p>
        </Centered>
      ) : (
        <>
          <div className="flex min-h-0 flex-1">
            <main className="min-w-0 flex-1 bg-panel">
              <ReplayEditor text={frame.code} language={frame.language} />
            </main>
            <aside
              className="hidden w-80 shrink-0 flex-col border-l border-board-edge bg-board md:flex"
              aria-label="Chat at this point"
            >
              <p className="border-b border-board-edge px-3 py-2 text-sm font-medium text-ink-soft">
                Chat up to this point
              </p>
              <ol
                className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 text-sm"
                data-testid="replay-chat"
              >
                {frame.chat.length === 0 && <li className="text-ink-faint">No messages yet.</li>}
                {frame.chat.map((m) => (
                  <li key={m.id}>
                    <span className="font-semibold" style={{ color: m.color }}>
                      {m.name}
                    </span>{' '}
                    <span className="break-words">{m.text}</span>
                  </li>
                ))}
              </ol>
            </aside>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-board-edge bg-white px-4 py-3">
            <button
              onClick={playing ? () => setPlaying(false) : play}
              className="h-9 min-w-20 rounded-md bg-marker-blue px-4 text-sm font-semibold text-white hover:bg-marker-blue-dark"
              data-testid="replay-toggle"
            >
              {playing ? 'Pause' : step >= timeline.length ? 'Replay' : 'Play'}
            </button>
            <div className="flex items-center gap-1" role="group" aria-label="Playback speed">
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  onClick={() => setSpeed(s)}
                  aria-pressed={speed === s}
                  className={`h-8 rounded px-2 text-sm tabular-nums ${
                    speed === s ? 'bg-ink text-white' : 'text-ink-soft hover:bg-board'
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
