'use client';

import { LIMITS, type ProblemDetail, truncateUtf8 } from '@pairprep/shared';
import { useEffect, useRef, useState } from 'react';
import type * as Y from 'yjs';
import { api } from '@/lib/api';
import { useYArray } from '@/lib/yhooks';
import { Button } from '../ui';
import type { RevealedHint } from './ProblemPanel';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

/** Host-only tools: private notes (stored by the API) and hints to reveal to the room. */
export function InterviewerPanel({
  roomId,
  token,
  problem,
  hints,
}: {
  roomId: string;
  token: string;
  problem: ProblemDetail | undefined;
  hints: Y.Array<RevealedHint>;
}) {
  const [notes, setNotes] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>('idle');
  const [clipped, setClipped] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const revealed = useYArray(hints);

  useEffect(() => {
    api.getNotes(roomId, token).then(
      (n) => setNotes(n.content),
      () => {
        setNotes('');
        setSave('error');
      },
    );
  }, [roomId, token]);

  function onNotesChange(next: string) {
    // The server limits notes in UTF-8 bytes, not characters.
    const limited = truncateUtf8(next, LIMITS.notesMaxBytes);
    const value = limited.text;
    setClipped(limited.truncated);
    setNotes(value);
    setSave('saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      api.saveNotes(roomId, token, value).then(
        () => setSave('saved'),
        () => setSave('error'),
      );
    }, 700);
  }

  const isRevealed = (index: number) =>
    revealed.some((h) => h.slug === problem?.slug && h.index === index);

  return (
    <div
      className="flex h-full min-h-0 flex-col gap-5 overflow-y-auto p-3 text-sm"
      data-testid="interviewer-panel"
    >
      <p className="text-ink-soft">Only you can see this panel.</p>

      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <label htmlFor="host-notes" className="font-semibold">
            Private notes
          </label>
          <span className="text-xs text-ink-faint" aria-live="polite" data-testid="notes-status">
            {save === 'saving'
              ? 'Saving…'
              : save === 'saved'
                ? 'Saved'
                : save === 'error'
                  ? 'Not saved'
                  : ''}
          </span>
        </div>
        <textarea
          id="host-notes"
          className="min-h-40 resize-y rounded-md border border-board-edge bg-white p-2 leading-relaxed focus:border-marker-blue focus:outline-none"
          placeholder="How is the candidate approaching the problem? Communication, edge cases, complexity…"
          value={notes ?? ''}
          disabled={notes === null}
          onChange={(e) => onNotesChange(e.target.value)}
          data-testid="host-notes"
        />
        {clipped && (
          <p className="text-xs text-marker-red" role="status" data-testid="notes-limit">
            Notes are limited to {LIMITS.notesMaxBytes / 1024} KB. The rest was cut off.
          </p>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="font-semibold">Hints</h3>
        {!problem ? (
          <p className="text-ink-soft">Pick a problem to see its hints.</p>
        ) : (
          problem.hints?.map((hint, index) => (
            <div
              key={index}
              className="flex flex-col gap-2 rounded-lg border border-board-edge bg-white p-2.5"
            >
              <p>{hint}</p>
              <Button
                variant="secondary"
                className="h-8 self-start text-xs"
                disabled={isRevealed(index)}
                onClick={() => hints.push([{ slug: problem.slug, index, text: hint }])}
                data-testid={`reveal-hint-${index}`}
              >
                {isRevealed(index) ? 'Shown to the room' : 'Show to the room'}
              </Button>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
