'use client';

import {
  type ChatMessage,
  DEFAULT_LANGUAGE,
  getLanguage,
  type LanguageId,
  LIMITS,
  type RevealedHint,
  utf8Length,
} from '@pairprep/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CodeEditor } from '@/components/editor/CodeEditor';
import { RemoteCursorStyles } from '@/components/editor/RemoteCursorStyles';
import { api, ApiError } from '@/lib/api';
import type { CollabSession } from '@/lib/collab';
import { useCollab } from '@/lib/useCollab';
import { useHostNotes } from '@/lib/useHostNotes';
import { useProblem, useProblemList } from '@/lib/useProblem';
import { useRunner } from '@/lib/useRunner';
import { useVerifiedHints } from '@/lib/useVerified';
import { useConnectionStatus, usePeers, useYArray, useYMapValue } from '@/lib/yhooks';
import { Button } from '../ui';
import { ChatPanel } from './ChatPanel';
import { ConnectionBadge } from './ConnectionBadge';
import { CopyLinkButton } from './CopyLinkButton';
import { InterviewerPanel } from './InterviewerPanel';
import { LanguageSelect } from './LanguageSelect';
import { OutputPanel } from './OutputPanel';
import { Participants } from './Participants';
import { ProblemPanel } from './ProblemPanel';
import type { RoomSession } from './RoomGate';
import { StdinBox } from './StdinBox';
import { Timer } from './Timer';

export function RoomWorkspace(props: RoomSession) {
  const collab = useCollab(props.room.id, props.session, props.rejoin);
  if (!collab) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-ink-soft">Connecting…</div>
    );
  }
  return <Workspace {...props} collab={collab} />;
}

/** Side panels start open on wide screens and closed on small ones. */
function useWideScreen(): boolean {
  const [wide, setWide] = useState(true);
  useEffect(() => setWide(window.matchMedia('(min-width: 1024px)').matches), []);
  return wide;
}

function Workspace({
  room,
  session,
  rename,
  rejoin,
  collab,
}: RoomSession & { collab: CollabSession }) {
  const isHost = session.participant.role === 'host';
  const notes = useHostNotes(room.id, session.token, isHost);
  const peers = usePeers(collab.awareness);
  const { status, synced } = useConnectionStatus(collab.provider);

  const storedLanguage = useYMapValue<string>(collab.meta, 'language');
  const language: LanguageId =
    storedLanguage && getLanguage(storedLanguage)
      ? (storedLanguage as LanguageId)
      : DEFAULT_LANGUAGE;
  const problemSlug = useYMapValue<string>(collab.meta, 'problemSlug') || undefined;

  const problems = useProblemList();
  const { detail: problem, loading, error } = useProblem(problemSlug, session.token);
  const hints = collab.doc.getArray<RevealedHint>('hints');
  const hintEntries = useYArray(hints);
  const revealedHints = useVerifiedHints(hintEntries, room.id);
  const chat = collab.doc.getArray<ChatMessage>('chat');

  const wide = useWideScreen();
  const [showProblem, setShowProblem] = useState(true);
  const [showSide, setShowSide] = useState(true);
  const [sideTab, setSideTab] = useState<'chat' | 'interviewer'>('chat');
  useEffect(() => {
    setShowProblem(wide);
    setShowSide(wide);
  }, [wide]);

  const runner = useRunner({
    output: collab.doc.getMap('output'),
    session,
    onUnauthorized: rejoin,
  });

  const runCode = () => {
    if (runner.busy) return;
    const stdin = (collab.meta.get('stdin') as string | undefined) ?? '';
    const code = collab.code.toString();
    void runner.execute('run', async () => {
      checkCodeSize(code);
      return api.run(room.id, session.token, { language, code, stdin });
    });
  };

  const runTests = () => {
    if (runner.busy || !problemSlug) return;
    const code = collab.code.toString();
    void runner.execute('test', async () => {
      checkCodeSize(code);
      return api.submit(room.id, session.token, { language, code, problemSlug });
    });
  };

  const useStarter = (code: string) => {
    const current = collab.code.toString().trim();
    if (current && !window.confirm('Replace the code in the editor with the starter code?')) return;
    collab.doc.transact(() => {
      collab.code.delete(0, collab.code.length);
      collab.code.insert(0, code);
    });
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
            {isHost && <span className="rounded bg-ink/5 px-1.5 text-xs text-ink-soft">host</span>}
          </button>
          <Link
            href={`/r/${room.id}/replay`}
            target="_blank"
            className="text-sm font-medium text-ink-soft hover:text-ink"
          >
            Replay
          </Link>
          <CopyLinkButton roomId={room.id} />
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {showProblem && (
          <div className="absolute inset-y-0 left-0 z-10 w-[min(380px,90vw)] shadow-xl lg:static lg:shadow-none">
            <ProblemPanel
              problems={problems}
              slug={problemSlug}
              onSelect={(slug) =>
                slug ? collab.meta.set('problemSlug', slug) : collab.meta.delete('problemSlug')
              }
              problem={problem}
              loading={loading}
              error={error}
              revealedHints={revealedHints}
              language={language}
              onUseStarter={useStarter}
            />
          </div>
        )}

        <main className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-panel-line bg-panel-raised px-3 py-1.5">
            <ToggleButton pressed={showProblem} onClick={() => setShowProblem((v) => !v)}>
              Problem
            </ToggleButton>
            <LanguageSelect value={language} onChange={(l) => collab.meta.set('language', l)} />
            <Timer meta={collab.meta} />
            <div className="ml-auto flex items-center gap-2">
              <Button
                variant="ghost"
                onClick={runTests}
                disabled={runner.busy || !problemSlug}
                className="h-8 text-slate-200 hover:bg-panel-line hover:text-white disabled:text-slate-500"
                title={problemSlug ? 'Run the examples and hidden tests' : 'Pick a problem first'}
                data-testid="run-tests-button"
              >
                Run tests
              </Button>
              <Button
                onClick={runCode}
                disabled={runner.busy}
                className="h-8"
                title="Run the code (Ctrl+Enter)"
                data-testid="run-button"
              >
                {runner.busy ? 'Running…' : 'Run'}
              </Button>
              <ToggleButton pressed={showSide} onClick={() => setShowSide((v) => !v)}>
                {isHost ? 'Chat & notes' : 'Chat'}
              </ToggleButton>
            </div>
          </div>
          <div className="min-h-0 flex-[1.8] bg-panel">
            <CodeEditor collab={collab} language={language} onRun={runCode} />
          </div>
          <div className="flex min-h-0 flex-1 border-t border-panel-line">
            <div className="w-56 shrink-0 border-r border-panel-line max-md:hidden">
              <StdinBox meta={collab.meta} />
            </div>
            <div className="min-w-0 flex-1">
              <OutputPanel
                roomId={room.id}
                running={runner.running}
                busy={runner.busy}
                latest={runner.latest}
              />
            </div>
          </div>
        </main>

        {showSide && (
          <aside
            className="absolute inset-y-0 right-0 z-10 flex w-[min(320px,90vw)] flex-col border-l border-board-edge bg-board shadow-xl lg:static lg:shadow-none"
            aria-label={isHost ? 'Chat and interviewer tools' : 'Chat'}
          >
            {isHost && (
              <div className="flex border-b border-board-edge" role="tablist">
                {(['chat', 'interviewer'] as const).map((tab) => (
                  <button
                    key={tab}
                    role="tab"
                    aria-selected={sideTab === tab}
                    onClick={() => setSideTab(tab)}
                    className={`flex-1 border-b-2 px-3 py-2 text-sm font-medium ${
                      sideTab === tab
                        ? 'border-marker-blue text-ink'
                        : 'border-transparent text-ink-soft hover:text-ink'
                    }`}
                    data-testid={`tab-${tab}`}
                  >
                    {tab === 'chat' ? 'Chat' : 'Interviewer'}
                  </button>
                ))}
              </div>
            )}
            <div className="min-h-0 flex-1">
              {isHost && sideTab === 'interviewer' ? (
                <InterviewerPanel
                  notes={notes}
                  problem={problem}
                  hints={hints}
                  revealed={revealedHints}
                />
              ) : (
                <ChatPanel chat={chat} me={session.participant} />
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

/** The server limits code in UTF-8 bytes; say so before sending a request it would reject. */
function checkCodeSize(code: string): void {
  const bytes = utf8Length(code);
  if (bytes > LIMITS.codeMaxBytes) {
    throw new ApiError(
      413,
      `The code is ${Math.ceil(bytes / 1024)} KB; the limit is ${LIMITS.codeMaxBytes / 1024} KB.`,
    );
  }
}

function ToggleButton({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      aria-pressed={pressed}
      onClick={onClick}
      className={`h-8 rounded-md px-2.5 text-sm font-medium ${
        pressed
          ? 'bg-panel-line text-slate-100'
          : 'text-slate-400 hover:bg-panel-line hover:text-slate-200'
      }`}
    >
      {children}
    </button>
  );
}
