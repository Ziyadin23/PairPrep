'use client';

import {
  type HintAttestation,
  LIMITS,
  type ProblemDetail,
  type RevealedHint,
  truncateUtf8,
} from '@pairprep/shared';
import { useState } from 'react';
import type * as Y from 'yjs';
import type { HostNotes } from '@/lib/useHostNotes';
import { Markdown } from '../Markdown';
import { Button } from '../ui';

/** Host-only tools: private notes (stored by the API) and hints to reveal to the room. */
export function InterviewerPanel({
  notes: hostNotes,
  problem,
  hints,
  revealed,
}: {
  /** Owned by the workspace, so it survives switching tabs. */
  notes: HostNotes;
  problem: ProblemDetail | undefined;
  hints: Y.Array<RevealedHint>;
  /** Hints already revealed, with valid signatures. */
  revealed: HintAttestation[];
}) {
  const { content: notes, state: save, loadError } = hostNotes;
  const [clipped, setClipped] = useState(false);

  function onNotesChange(next: string) {
    // The server limits notes in UTF-8 bytes, not characters.
    const limited = truncateUtf8(next, LIMITS.notesMaxBytes);
    setClipped(limited.truncated);
    hostNotes.change(limited.text);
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
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="host-notes" className="font-semibold">
            Private notes
          </label>
          <span
            className="flex items-center gap-2 text-xs text-ink-faint"
            aria-live="polite"
            data-testid="notes-status"
          >
            {loadError ? (
              <>
                <span className="text-marker-red">Could not load</span>
                <button
                  type="button"
                  onClick={hostNotes.retryLoad}
                  className="font-medium text-marker-blue underline"
                >
                  Retry
                </button>
              </>
            ) : save === 'saving' ? (
              'Saving…'
            ) : save === 'saved' ? (
              'Saved'
            ) : save === 'retrying' ? (
              'Not saved, retrying…'
            ) : save === 'error' ? (
              <>
                <span className="text-marker-red">Not saved</span>
                <button
                  type="button"
                  onClick={hostNotes.retrySave}
                  className="font-medium text-marker-blue underline"
                >
                  Retry
                </button>
              </>
            ) : (
              ''
            )}
          </span>
        </div>
        <textarea
          id="host-notes"
          className="min-h-40 resize-y rounded-md border border-board-edge bg-surface p-2 leading-relaxed focus:border-marker-blue"
          placeholder={
            loadError
              ? 'Notes could not be loaded. Click Retry above before editing.'
              : 'How is the candidate approaching the problem? Communication, edge cases, complexity…'
          }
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
        <h2 className="font-semibold">Hints</h2>
        {!problem ? (
          <p className="text-ink-soft">Pick a problem to see its hints.</p>
        ) : (
          problem.hints?.map((hint, index) => (
            <div
              key={index}
              className="flex flex-col gap-2 rounded-lg border border-board-edge bg-surface p-2.5"
            >
              <Markdown text={hint} />
              <Button
                variant="secondary"
                className="h-8 self-start text-xs"
                disabled={isRevealed(index) || !problem.signedHints?.[index]}
                onClick={() => {
                  // The API signed this hint for the room, so guests can trust it.
                  const signed = problem.signedHints?.[index];
                  if (signed) hints.push([{ signed }]);
                }}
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
