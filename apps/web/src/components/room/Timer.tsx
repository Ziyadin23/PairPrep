'use client';

import type { TimerState } from '@pairprep/shared';
import { useEffect, useState } from 'react';
import type * as Y from 'yjs';
import { serverNow, syncServerClock } from '@/lib/serverClock';
import { formatClock, freshTimer, pause, remainingMs, start } from '@/lib/timer';
import { useYMapValue } from '@/lib/yhooks';

const DURATIONS = [15, 30, 45, 60];

/**
 * A countdown shared by the whole room. Anyone can start, pause or reset it.
 * Its times are in server time (see serverClock), so browsers whose clocks
 * are set differently still show the same time left.
 */
export function Timer({ meta }: { meta: Y.Map<unknown> }) {
  const timer = useYMapValue<TimerState>(meta, 'timer') ?? freshTimer();
  const running = timer.startedAt !== null;
  const [now, setNow] = useState(() => serverNow());

  useEffect(() => {
    void syncServerClock().then(() => setNow(serverNow()));
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(serverNow()), 250);
    return () => window.clearInterval(id);
  }, [running]);

  const left = remainingMs(timer, running ? now : serverNow());
  const done = running && left === 0;
  const fresh = !running && timer.remainingMs === timer.durationMs;
  const set = (next: TimerState) => meta.set('timer', next);

  return (
    <div className="flex items-center gap-1.5" role="group" aria-label="Timer">
      <span
        className={`min-w-[4.5ch] font-mono text-sm tabular-nums ${done ? 'text-rose-300' : running ? 'text-slate-100' : 'text-slate-400'}`}
        data-testid="timer-display"
        aria-live={done ? 'assertive' : 'off'}
      >
        {done ? "Time's up" : formatClock(left)}
      </span>
      {fresh && (
        <select
          aria-label="Timer length"
          className="h-7 rounded border border-panel-line bg-panel px-1 text-xs text-slate-200 focus:outline-none"
          value={timer.durationMs / 60_000}
          onChange={(e) => set(freshTimer(Number(e.target.value) * 60_000))}
        >
          {DURATIONS.map((m) => (
            <option key={m} value={m}>
              {m} min
            </option>
          ))}
        </select>
      )}
      <button
        className="h-7 rounded px-2 text-xs font-semibold text-slate-200 hover:bg-panel-line"
        onClick={() => set(running ? pause(timer, serverNow()) : start(timer, serverNow()))}
        data-testid="timer-toggle"
      >
        {running ? 'Pause' : fresh ? 'Start timer' : 'Resume'}
      </button>
      {!fresh && (
        <button
          className="h-7 rounded px-2 text-xs text-slate-400 hover:bg-panel-line hover:text-slate-200"
          onClick={() => set(freshTimer(timer.durationMs))}
        >
          Reset
        </button>
      )}
    </div>
  );
}
