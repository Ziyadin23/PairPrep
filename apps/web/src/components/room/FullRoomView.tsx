'use client';

import { DEFAULT_LANGUAGE, getLanguage, type LanguageId, type RoomInfo } from '@pairprep/shared';
import Link from 'next/link';
import { CodeEditor } from '@/components/editor/CodeEditor';
import type { CollabSession } from '@/lib/collab';
import { useYMapValue } from '@/lib/yhooks';

/**
 * Shown once a room hits its history size limit (WebSocket close code 4413).
 * Displays the final code in a read-only editor without writing anything to the
 * shared document, alongside links to replay or start a fresh room.
 */
export function FullRoomView({ room, collab }: { room: RoomInfo; collab: CollabSession }) {
  const storedLanguage = useYMapValue<string>(collab.meta, 'language');
  const language: LanguageId =
    storedLanguage && getLanguage(storedLanguage)
      ? (storedLanguage as LanguageId)
      : DEFAULT_LANGUAGE;

  return (
    <div className="flex h-dvh flex-col bg-board text-ink" data-testid="room-full-view">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-board-edge bg-surface px-4 py-2.5">
        <Link href="/" className="font-bold tracking-tight">
          PairPrep
        </Link>
        <h1 className="min-w-0 max-w-[28ch] truncate text-[15px] font-medium text-ink-soft">
          {room.name}
        </h1>
        <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
          Read-only
        </span>
        <div className="ml-auto flex items-center gap-3">
          <Link
            href={`/r/${room.id}/replay`}
            className="rounded-md border border-board-edge bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:bg-board"
          >
            Replay
          </Link>
          <Link
            href="/"
            className="rounded-md bg-marker-blue px-3 py-1.5 text-sm font-semibold text-white hover:bg-marker-blue/90"
          >
            Start a new room
          </Link>
        </div>
      </header>

      <div
        role="status"
        className="border-b border-amber-500/30 bg-amber-50 px-4 py-2.5 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100"
      >
        This room has reached its history size limit and is now read-only. You can still copy the
        final code, watch the{' '}
        <Link href={`/r/${room.id}/replay`} className="font-semibold underline">
          replay
        </Link>
        , or{' '}
        <Link href="/" className="font-semibold underline">
          start a new room
        </Link>
        .
      </div>

      <main className="min-h-0 flex-1 bg-panel">
        <CodeEditor collab={collab} language={language} readOnly />
      </main>
    </div>
  );
}
