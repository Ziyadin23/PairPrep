'use client';

import Link from 'next/link';
import { CopyLinkButton } from './CopyLinkButton';
import { RoomGate } from './RoomGate';

export function RoomPage({ roomId }: { roomId: string }) {
  return (
    <RoomGate roomId={roomId}>
      {({ room, session, rename }) => (
        <div className="flex min-h-dvh flex-col">
          <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-board-edge bg-white px-4 py-2.5">
            <Link href="/" className="font-bold tracking-tight">
              PairPrep
            </Link>
            <h1
              className="min-w-0 truncate text-[15px] font-medium text-ink-soft"
              data-testid="room-name"
            >
              {room.name}
            </h1>
            <div className="ml-auto flex items-center gap-3">
              <button
                onClick={rename}
                className="flex items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-board"
                title="Change your display name"
              >
                <span
                  className="size-2.5 rounded-full"
                  style={{ background: session.participant.color }}
                />
                <span data-testid="my-name">{session.participant.name}</span>
                {session.participant.role === 'host' && (
                  <span className="rounded bg-ink/5 px-1.5 text-xs text-ink-soft">host</span>
                )}
              </button>
              <CopyLinkButton roomId={room.id} />
            </div>
          </header>
          <main className="flex flex-1 items-center justify-center p-6 text-ink-soft">
            You are in the room.
          </main>
        </div>
      )}
    </RoomGate>
  );
}
