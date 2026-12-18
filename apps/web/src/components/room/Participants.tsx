'use client';

import { contrastOnColor } from '@pairprep/shared';
import type { Peer } from '@/lib/yhooks';

const MAX_VISIBLE = 5;

/**
 * The other people in the room (you are shown separately), one entry per
 * participant even if someone has two tabs open.
 */
export function Participants({ peers }: { peers: Peer[] }) {
  const me = peers.find((p) => p.isMe)?.user.id;
  const seen = new Set<string>();
  const people = peers.filter((p) => {
    if (p.isMe || p.user.id === me || seen.has(p.user.id)) return false;
    seen.add(p.user.id);
    return true;
  });
  const visible = people.slice(0, MAX_VISIBLE);
  const overflow = people.length - visible.length;

  return (
    <ul
      className="flex items-center gap-1"
      aria-label="Others in this room"
      data-testid="participants"
    >
      {visible.map(({ clientId, user }) => (
        <li
          key={clientId}
          className="flex items-center gap-1.5 rounded-full bg-board py-0.5 pr-2.5 pl-1 text-sm"
          title={user.role === 'host' ? `${user.name} (host)` : user.name}
        >
          <span
            className="flex size-5 items-center justify-center rounded-full text-[11px] font-bold"
            style={{ background: user.color, color: contrastOnColor(user.color) }}
            aria-hidden="true"
          >
            {user.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="max-w-[10ch] truncate">{user.name}</span>
        </li>
      ))}
      {overflow > 0 && (
        <li
          className="rounded-full bg-board px-2 py-0.5 text-xs font-medium text-ink-soft"
          title={people
            .slice(MAX_VISIBLE)
            .map((p) => p.user.name)
            .join(', ')}
        >
          +{overflow}
        </li>
      )}
    </ul>
  );
}
