'use client';

import type { TimerState } from '@pairprep/shared';
import { useEffect, useState } from 'react';
import type * as Y from 'yjs';
import { serverNow, syncServerClock } from '@/lib/serverClock';
import { formatClock, freshTimer, pause, remainingMs, start } from '@/lib/timer';
import { useYMapValue } from '@/lib/yhooks';

const DURATIONS = [15, 30, 45, 60];

function sanitizeTimer(raw: unknown): TimerState {
  if (!raw || typeof raw !== 'object') return freshTimer();
  const t = raw as Partial<TimerState>;
  const durationMs =
    typeof t.durationMs === 'number' && Number.isFinite(t.durationMs) && t.durationMs > 0
      ? Math.min(t.durationMs, 180 * 60_000)
      : freshTimer().durationMs;
  const rem =
    typeof t.remainingMs === 'number' && Number.isFinite(t.remainingMs) && t.remainingMs >= 0
      ? Math.min(t.remainingMs, 180 * 60_000)
      : durationMs;
  const startedAt =
    typeof t.startedAt === 'number' && Number.isFinite(t.startedAt) ? t.startedAt : null;
  return { durationMs, startedAt, remainingMs: rem };
}

/**
 * A countdown shared by the whole room. Anyone can start, pause, extend or reset it.
 * Its times are in server time (see serverClock), so browsers whose clocks
 * are set differently still show the same time left.
 */
export function Timer({ meta }: { meta: Y.Map<unknown> }) {
  const rawTimer = useYMapValue<unknown>(meta, 'timer');
  const timer = sanitizeTimer(rawTimer);
  const running = timer.startedAt !== null;
  const [now, setNow] = useState(() => serverNow());

  useEffect(() => {
    void syncServerClock().then(() => setNow(serverNow()));
  }, []);

  const left = remainingMs(timer, running ? now : serverNow());
  const done = running && left === 0;

  // Stop the 250 ms polling loop once the countdown hits zero.
  useEffect(() => {
    if (!running || done) return;
    const id = window.setInterval(() => setNow(serverNow()), 250);
    return () => window.clearInterval(id);
  }, [running, done]);

  // Surface timer completion in the browser tab title while time is up.
  useEffect(() => {
    if (!done) return;
    const prev = document.title;
    document.title = "Time's up · PairPrep";
    return () => {
      document.title = prev;
    };
  }, [done]);

  const fresh = !running && timer.remainingMs === timer.durationMs;
  const set = (next: TimerState) => meta.set('timer', next);

  const addFiveMinutes = () => {
    const currentNow = serverNow();
    const currentLeft = remainingMs(timer, currentNow);
    const added = 5 * 60_000;
    set({
      durationMs: Math.max(timer.durationMs, currentLeft + added),
      startedAt: running && !done ? currentNow : null,
      remainingMs: currentLeft + added,
    });
  };

  return (
    <div className="flex items-center gap-1.5" role="group" aria-label="Timer">
      <span
        className={`min-w-[4.5ch] font-mono text-sm tabular-nums ${done ? 'text-rose-300' : running ? 'text-slate-100' : 'text-slate-300'}`}
        data-testid="timer-display"
      >
        {done ? "Time's up" : formatClock(left)}
      </span>
      <span className="sr-only" role="alert" aria-live="assertive">
        {done ? "Timer finished. Time's up." : ''}
      </span>
      {fresh && (
        <select
          aria-label="Timer length"
          className="h-7 rounded border border-panel-line bg-panel px-1 text-xs text-slate-200 focus:border-marker-blue"
          value={DURATIONS.includes(timer.durationMs / 60_000) ? timer.durationMs / 60_000 : 45}
          onChange={(e) => set(freshTimer(Number(e.target.value) * 60_000))}
        >
          {DURATIONS.map((m) => (
            <option key={m} value={m}>
              {m} min
            </option>
          ))}
        </select>
      )}
      {done ? (
        <button
          type="button"
          className="h-7 rounded px-2 text-xs font-semibold text-slate-100 hover:bg-panel-line"
          onClick={() => set(freshTimer(timer.durationMs))}
          data-testid="timer-toggle"
        >
          Reset
        </button>
      ) : (
        <button
          type="button"
          className="h-7 rounded px-2 text-xs font-semibold text-slate-200 hover:bg-panel-line"
          onClick={() => set(running ? pause(timer, serverNow()) : start(timer, serverNow()))}
          data-testid="timer-toggle"
        >
          {running ? 'Pause' : fresh ? 'Start timer' : 'Resume'}
        </button>
      )}
      {!fresh && (
        <>
          <button
            type="button"
            className="h-7 rounded px-1.5 text-xs text-slate-300 hover:bg-panel-line hover:text-white"
            onClick={addFiveMinutes}
            title="Add 5 minutes to the timer"
          >
            +5m
          </button>
          {!done && (
            <button
              type="button"
              className="h-7 rounded px-2 text-xs text-slate-300 hover:bg-panel-line hover:text-slate-100"
              onClick={() => set(freshTimer(timer.durationMs))}
            >
              Reset
            </button>
          )}
        </>
      )}
    </div>
  );
}
