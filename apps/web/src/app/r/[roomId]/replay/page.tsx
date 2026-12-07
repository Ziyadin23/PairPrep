import { ReplayPlayer } from '@/components/replay/ReplayPlayer';

export const metadata = { title: 'Replay - PairPrep' };

export default async function Page({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  return <ReplayPlayer roomId={roomId} />;
}
