'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { forgetRoom, getRecentRooms, type RecentRoom } from '@/lib/identity';
import { formatAgo } from '@/lib/time';

/** Rooms opened in this browser, so that a lost link does not mean a lost room. */
export function RecentRooms() {
  const [rooms, setRooms] = useState<RecentRoom[] | null>(null);
  const section = useRef<HTMLElement>(null);
  // Read after mounting: the server cannot know what this browser remembers.
  useEffect(() => {
    const saved = getRecentRooms();
    if (saved.length > 0) setRooms(saved);
  }, []);

  function remove(id: string) {
    forgetRoom(id);
    setRooms(getRecentRooms());
    // The button is about to disappear; keep keyboard focus in this place on the page.
    section.current?.focus();
  }

  if (!rooms) return null;
  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-labelledby="recent-rooms"
      className="flex flex-col gap-2 focus:outline-none"
    >
      <h2 id="recent-rooms" className="text-sm font-medium text-ink-soft">
        Your recent rooms
      </h2>
      {rooms.length === 0 ? (
        <p className="text-[15px] text-ink-soft">The list is empty.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-board-edge rounded-md border border-board-edge bg-surface">
          {rooms.map((room) => (
            <li key={room.id} className="flex items-center gap-3 px-3 py-2">
              <Link
                href={`/r/${room.id}`}
                aria-describedby={`opened-${room.id}`}
                className="min-w-0 flex-1 truncate text-[15px] font-medium text-ink hover:text-marker-blue hover:underline"
              >
                {room.name}
              </Link>
              <span id={`opened-${room.id}`} className="shrink-0 text-sm text-ink-faint">
                {formatAgo(room.openedAt, Date.now())}
              </span>
              <button
                type="button"
                onClick={() => remove(room.id)}
                aria-label={`Remove ${room.name} from this list`}
                className="shrink-0 rounded px-1.5 py-0.5 text-sm text-ink-soft hover:text-ink"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-ink-faint">Only this browser keeps this list.</p>
    </section>
  );
}
