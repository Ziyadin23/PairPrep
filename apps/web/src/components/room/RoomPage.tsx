'use client';

import { RoomGate } from './RoomGate';
import { RoomWorkspace } from './RoomWorkspace';

export function RoomPage({ roomId }: { roomId: string }) {
  return <RoomGate roomId={roomId}>{(session) => <RoomWorkspace {...session} />}</RoomGate>;
}
