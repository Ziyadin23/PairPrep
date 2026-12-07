'use client';

import type { ConnectionStatus } from '@/lib/yhooks';

const LABELS: Record<ConnectionStatus, { text: string; dot: string }> = {
  connected: { text: 'Live', dot: 'bg-marker-green' },
  connecting: { text: 'Connecting', dot: 'bg-amber-500 animate-pulse' },
  disconnected: { text: 'Offline, edits saved locally', dot: 'bg-marker-red' },
};

export function ConnectionBadge({ status, synced }: { status: ConnectionStatus; synced: boolean }) {
  const effective = status === 'connected' && !synced ? 'connecting' : status;
  const { text, dot } = LABELS[effective];
  return (
    <span
      className="flex items-center gap-1.5 text-sm text-ink-soft"
      role="status"
      data-testid="connection-status"
      data-status={effective}
    >
      <span className={`size-2 rounded-full ${dot}`} aria-hidden="true" />
      {text}
    </span>
  );
}
