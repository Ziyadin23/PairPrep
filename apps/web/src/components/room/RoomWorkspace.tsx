'use client';

import { DEFAULT_LANGUAGE, getLanguage, type LanguageId } from '@pairprep/shared';
import Link from 'next/link';
import { CodeEditor } from '@/components/editor/CodeEditor';
import { RemoteCursorStyles } from '@/components/editor/RemoteCursorStyles';
import type { CollabSession } from '@/lib/collab';
import { api } from '@/lib/api';
import { useCollab } from '@/lib/useCollab';
import { useRunner } from '@/lib/useRunner';
import { useConnectionStatus, usePeers, useYMapValue } from '@/lib/yhooks';
import { ConnectionBadge } from './ConnectionBadge';
import { CopyLinkButton } from './CopyLinkButton';
import { Button } from '../ui';
import { LanguageSelect } from './LanguageSelect';
import { OutputPanel } from './OutputPanel';
import { Participants } from './Participants';
import type { RoomSession } from './RoomGate';
import { StdinBox } from './StdinBox';

export function RoomWorkspace(props: RoomSession) {
  const collab = useCollab(props.room.id, props.session, props.rejoin);
  if (!collab) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-ink-soft">Connecting…</div>
    );
  }
  return <Workspace {...props} collab={collab} />;
}

function Workspace({
  room,
  session,
  rename,
  rejoin,
  collab,
}: RoomSession & { collab: CollabSession }) {
  const peers = usePeers(collab.awareness);
  const { status, synced } = useConnectionStatus(collab.provider);
  const stored = useYMapValue<string>(collab.meta, 'language');
  const language: LanguageId =
    stored && getLanguage(stored) ? (stored as LanguageId) : DEFAULT_LANGUAGE;
  const output = collab.doc.getMap('output');
  const runner = useRunner({ output, session, onUnauthorized: rejoin });

  const runCode = () => {
    if (runner.busy) return;
    const stdin = (collab.meta.get('stdin') as string | undefined) ?? '';
    void runner.execute('run', language, () =>
      api.run(room.id, session.token, { language, code: collab.code.toString(), stdin }),
    );
  };

  return (
    <div className="flex h-dvh flex-col">
      <RemoteCursorStyles peers={peers} />
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-board-edge bg-white px-4 py-2">
        <Link href="/" className="font-bold tracking-tight">
          PairPrep
        </Link>
        <h1
          className="min-w-0 max-w-[24ch] truncate text-[15px] font-medium text-ink-soft"
          data-testid="room-name"
        >
          {room.name}
        </h1>
        <ConnectionBadge status={status} synced={synced} />
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <Participants peers={peers} />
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

      <main className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-3 border-b border-panel-line bg-panel-raised px-3 py-1.5">
          <LanguageSelect value={language} onChange={(l) => collab.meta.set('language', l)} />
          <Button
            onClick={runCode}
            disabled={runner.busy}
            className="ml-auto h-8"
            title="Run the code (Ctrl+Enter)"
            data-testid="run-button"
          >
            {runner.busy ? 'Running…' : 'Run'}
          </Button>
        </div>
        <div className="min-h-0 flex-[1.8] bg-panel">
          <CodeEditor collab={collab} language={language} onRun={runCode} />
        </div>
        <div className="flex min-h-0 flex-1 border-t border-panel-line">
          <div className="w-64 shrink-0 border-r border-panel-line max-sm:hidden">
            <StdinBox meta={collab.meta} />
          </div>
          <div className="min-w-0 flex-1">
            <OutputPanel running={runner.running} busy={runner.busy} latest={runner.latest} />
          </div>
        </div>
      </main>
    </div>
  );
}
