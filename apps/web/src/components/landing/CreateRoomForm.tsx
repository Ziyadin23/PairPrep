'use client';

import { LIMITS } from '@pairprep/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { getDisplayName, setDisplayName, setHostKey } from '@/lib/identity';
import { Button, ErrorText, TextField } from '../ui';

export function CreateRoomForm() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [roomName, setRoomName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => setName(getDisplayName()), []);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError('Enter your name so others know who is typing.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { room, hostKey } = await api.createRoom(roomName.trim() || undefined);
      setDisplayName(name.trim());
      setHostKey(room.id, hostKey);
      router.push(`/r/${room.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create the room. Try again.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" aria-label="Create a room">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="display-name"
          label="Your name"
          placeholder="Ada"
          required
          autoComplete="nickname"
          maxLength={LIMITS.displayNameMax}
          value={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'create-room-error' : undefined}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError('');
          }}
        />
        <TextField
          id="room-name"
          label="Room name (optional)"
          placeholder="Friday mock interview"
          maxLength={LIMITS.roomNameMax}
          value={roomName}
          onChange={(e) => setRoomName(e.target.value)}
        />
      </div>
      <ErrorText id="create-room-error">{error}</ErrorText>
      <div>
        <Button type="submit" disabled={busy} className="h-11 px-6 text-[15px]">
          {busy ? 'Creating room…' : 'Create room'}
        </Button>
      </div>
    </form>
  );
}
