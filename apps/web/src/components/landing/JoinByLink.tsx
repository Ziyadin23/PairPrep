'use client';

import { parseRoomInput } from '@pairprep/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, ErrorText } from '../ui';

export function JoinByLink() {
  const router = useRouter();
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const roomId = parseRoomInput(value);
    if (!roomId) {
      setError('That does not look like a PairPrep room link.');
      return;
    }
    router.push(`/r/${roomId}`);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2" aria-label="Join a room">
      <label htmlFor="room-link" className="text-sm font-medium text-ink-soft">
        Got a link from someone? Paste it here.
      </label>
      <div className="flex gap-2">
        <input
          id="room-link"
          className="h-10 min-w-0 flex-1 rounded-md border border-board-edge bg-surface px-3 text-[15px] text-ink placeholder:text-ink-faint focus:border-marker-blue focus:ring-2 focus:ring-marker-blue/25 focus-visible:outline-2 focus-visible:outline-transparent"
          placeholder="https://…/r/…"
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'room-link-error' : undefined}
          onChange={(e) => {
            setValue(e.target.value);
            setError('');
          }}
        />
        <Button type="submit" variant="secondary">
          Join room
        </Button>
      </div>
      <ErrorText id="room-link-error">{error}</ErrorText>
    </form>
  );
}
