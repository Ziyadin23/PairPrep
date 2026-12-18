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
import { useCallback, useEffect, useRef, useState } from 'react';
import { CodeEditor } from '@/components/editor/CodeEditor';
import { RemoteCursorStyles } from '@/components/editor/RemoteCursorStyles';
import { PanelErrorBoundary } from '@/components/PanelErrorBoundary';
import { ThemeToggle } from '@/components/ThemeToggle';
import { api, ApiError } from '@/lib/api';
import type { CollabSession, RoomCloseReason } from '@/lib/collab';
import { useEditorPrefs } from '@/lib/editorPrefs';
import { useCollab } from '@/lib/useCollab';
import { useHostNotes } from '@/lib/useHostNotes';
import { useProblem, useProblemList } from '@/lib/useProblem';
import { useRunner } from '@/lib/useRunner';
import { useVerifiedHints } from '@/lib/useVerified';
import { useConnectionStatus, usePeers, useYArray, useYMapValue, useYTextHash } from '@/lib/yhooks';
import { Button } from '../ui';
import { ChatPanel } from './ChatPanel';
import { ConnectionBadge } from './ConnectionBadge';
import { CopyLinkButton } from './CopyLinkButton';
import { type CustomTestEntry, CustomTestsPanel } from './CustomTestsPanel';
import { EditorSettingsPopover } from './EditorSettingsPopover';
import { FullRoomView } from './FullRoomView';
import { InterviewerPanel } from './InterviewerPanel';
import { LanguageSelect } from './LanguageSelect';
import { OutputPanel } from './OutputPanel';
import { Participants } from './Participants';
import { ProblemPanel } from './ProblemPanel';
import type { RoomSession } from './RoomGate';
import { SplitHandle } from './SplitHandle';
import { StdinBox } from './StdinBox';
import { Timer } from './Timer';

const LAYOUT_KEY = 'pairprep:layout';
const DEFAULT_LAYOUT = { problemWidth: 380, sideWidth: 320, editorRatio: 0.64 };

interface LayoutSizes {
  problemWidth: number;
  sideWidth: number;
  editorRatio: number;
}

function loadLayout(): LayoutSizes {
  if (typeof window === 'undefined') return DEFAULT_LAYOUT;
  try {
    const raw = window.localStorage.getItem(LAYOUT_KEY);
    if (!raw) return DEFAULT_LAYOUT;
    const parsed = JSON.parse(raw) as Partial<LayoutSizes>;
    return {
      problemWidth: clamp(parsed.problemWidth ?? DEFAULT_LAYOUT.problemWidth, 260, 560),
      sideWidth: clamp(parsed.sideWidth ?? DEFAULT_LAYOUT.sideWidth, 260, 480),
      editorRatio: clamp(parsed.editorRatio ?? DEFAULT_LAYOUT.editorRatio, 0.25, 0.8),
    };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

function saveLayout(layout: LayoutSizes): void {
  try {
    window.localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    // Ignore storage errors.
  }
}

function clamp(value: number, min: number, max: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}

export function RoomWorkspace(props: RoomSession) {
  const { collab, closeReason, retry } = useCollab(props.room.id, props.session, props.rejoin);
  if (!collab) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-ink-soft">Connecting…</div>
    );
  }
  if (closeReason === 'full') {
    return <FullRoomView room={props.room} collab={collab} />;
  }
  return <Workspace {...props} collab={collab} closeReason={closeReason} retryConnection={retry} />;
}

/** Tracks whether the viewport is wide enough for side-by-side panels (>= 1024px). */
function useWideScreen(): boolean {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    setWide(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setWide(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return wide;
}

function useIsMac(): boolean {
  const [isMac, setIsMac] = useState(false);
  useEffect(() => {
    setIsMac(/mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent));
  }, []);
  return isMac;
}

function Workspace({
  room,
  session,
  rename,
  rejoin,
  collab,
  closeReason,
  retryConnection,
}: RoomSession & {
  collab: CollabSession;
  closeReason: RoomCloseReason | null;
  retryConnection: () => void;
}) {
  const isHost = session.participant.role === 'host';
  const notes = useHostNotes(room.id, session.token, isHost, rejoin);
  const peers = usePeers(collab.awareness);
  const { status, synced } = useConnectionStatus(collab.provider);
  const [editorPrefs, updateEditorPrefs] = useEditorPrefs();
  const isMac = useIsMac();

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
  const revealedHints = useVerifiedHints(hintEntries, room.id, synced);
  const chat = collab.doc.getArray<ChatMessage>('chat');
  const chatMessages = useYArray(chat);
  const customTests = collab.doc.getArray<CustomTestEntry>('customTests');
  const customTestEntries = useYArray(customTests);

  const wide = useWideScreen();
  const [showProblem, setShowProblem] = useState(true);
  const [showSide, setShowSide] = useState(true);
  const [sideTab, setSideTab] = useState<'chat' | 'interviewer'>('chat');
  const [bottomTab, setBottomTab] = useState<'output' | 'stdin' | 'custom'>('output');
  const [inputMode, setInputMode] = useState<'stdin' | 'custom'>('stdin');
  const [layout, setLayout] = useState<LayoutSizes>(DEFAULT_LAYOUT);
  const [pendingStarter, setPendingStarter] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const mainColumnRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLayout(loadLayout());
  }, []);

  useEffect(() => {
    setShowProblem(wide);
    setShowSide(wide);
  }, [wide]);

  // Close narrow-viewport overlay drawers on Escape.
  useEffect(() => {
    if (wide || (!showProblem && !showSide)) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowProblem(false);
        setShowSide(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [wide, showProblem, showSide]);

  // Track unread chat messages when Chat is closed or behind the Interviewer tab.
  const chatVisible = showSide && (!isHost || sideTab === 'chat');
  const [seenChatCount, setSeenChatCount] = useState(chatMessages.length);
  useEffect(() => {
    if (chatVisible) setSeenChatCount(chatMessages.length);
  }, [chatVisible, chatMessages.length]);
  const unreadChat = chatVisible ? 0 : Math.max(0, chatMessages.length - seenChatCount);

  const runner = useRunner({
    output: collab.doc.getMap('output'),
    session,
    onUnauthorized: rejoin,
  });

  const codeHash = useYTextHash(collab.code, runner.latest?.kind === 'result');

  const updateLayout = useCallback((updater: (prev: LayoutSizes) => LayoutSizes) => {
    setLayout((prev) => {
      const next = updater(prev);
      saveLayout(next);
      return next;
    });
  }, []);

  const toggleProblem = () => {
    setShowProblem((prev) => {
      const next = !prev;
      if (next && !wide) setShowSide(false);
      return next;
    });
  };

  const toggleSide = () => {
    setShowSide((prev) => {
      const next = !prev;
      if (next && !wide) setShowProblem(false);
      return next;
    });
  };

  const runCode = () => {
    if (runner.busy) return;
    setBottomTab('output');
    const stdin = (collab.meta.get('stdin') as string | undefined) ?? '';
    const code = collab.code.toString();
    void runner.execute('run', async () => {
      checkCodeSize(code);
      return api.run(room.id, session.token, { language, code, stdin });
    });
  };

  const runTests = () => {
    if (runner.busy || !problemSlug) return;
    setBottomTab('output');
    const code = collab.code.toString();
    void runner.execute('test', async () => {
      checkCodeSize(code);
      return api.submit(room.id, session.token, { language, code, problemSlug });
    });
  };

  const runCustomTests = (cases: { input: string; expected?: string }[]) => {
    if (runner.busy || cases.length === 0) return;
    setBottomTab('output');
    const code = collab.code.toString();
    void runner.execute('test', async () => {
      checkCodeSize(code);
      return api.customTests(room.id, session.token, { language, code, cases });
    });
  };

  const applyStarter = (code: string) => {
    collab.doc.transact(() => {
      collab.code.delete(0, collab.code.length);
      collab.code.insert(0, code);
    });
    setPendingStarter(null);
  };

  const useStarter = (code: string) => {
    const current = collab.code.toString().trim();
    if (!current || current === code.trim()) {
      applyStarter(code);
      return;
    }
    setPendingStarter(code);
  };

  const loadExampleIntoStdin = (input: string) => {
    collab.meta.set('stdin', input);
    setInputMode('stdin');
    setBottomTab('stdin');
  };

  const copyCode = async () => {
    const text = collab.code.toString();
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // Ignore if clipboard unavailable.
    }
  };

  const downloadCode = () => {
    const file = getLanguage(language)?.file ?? 'solution.txt';
    const blob = new Blob([collab.code.toString()], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file;
    a.click();
    URL.revokeObjectURL(url);
  };

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isHost) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      setSideTab((t) => (t === 'chat' ? 'interviewer' : 'chat'));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setSideTab('chat');
    } else if (event.key === 'End') {
      event.preventDefault();
      setSideTab('interviewer');
    }
  };

  const runShortcut = isMac ? '⌘+Enter' : 'Ctrl+Enter';
  const testShortcut = isMac ? '⌘+⇧+Enter' : 'Ctrl+Shift+Enter';

  return (
    <div className="flex h-dvh flex-col">
      <a
        href="#code-editor-region"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-marker-blue focus:px-3 focus:py-1.5 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to code editor
      </a>
      <RemoteCursorStyles peers={peers} />
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-board-edge bg-surface px-4 py-2">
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
        <div className="ml-auto flex flex-wrap items-center gap-2.5">
          <Participants peers={peers} />
          <button
            type="button"
            onClick={rename}
            className="flex items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-board"
            title="Change your display name"
          >
            <span
              className="size-2.5 rounded-full"
              style={{ background: session.participant.color }}
            />
            <span data-testid="my-name">{session.participant.name}</span>
            {isHost && <span className="rounded bg-ink/10 px-1.5 text-xs text-ink-soft">host</span>}
          </button>
          <ThemeToggle />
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

      {closeReason && closeReason !== 'full' && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-marker-red/30 bg-marker-red/10 px-4 py-2 text-sm text-ink"
          data-testid="connection-banner"
        >
          <span>
            {closeReason === 'not-found'
              ? 'This room is no longer available on the server. Your local edits remain visible below.'
              : closeReason === 'rate-limited'
                ? 'Sync paused because too many updates were sent in a short time.'
                : 'The sync server is temporarily unavailable. Reconnecting…'}
          </span>
          {closeReason === 'rate-limited' && (
            <Button variant="secondary" className="h-7 px-2.5 text-xs" onClick={retryConnection}>
              Reconnect
            </Button>
          )}
        </div>
      )}

      {pendingStarter !== null && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-50 px-4 py-2 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100"
          data-testid="starter-confirm-banner"
        >
          <span>Replace the current code in the editor with the starter template?</span>
          <div className="flex items-center gap-2">
            <Button
              className="h-7 px-2.5 text-xs"
              onClick={() => applyStarter(pendingStarter)}
              data-testid="confirm-starter-replace"
            >
              Replace code
            </Button>
            <Button
              variant="secondary"
              className="h-7 px-2.5 text-xs"
              onClick={() => setPendingStarter(null)}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1">
        {!wide && (showProblem || showSide) && (
          <div
            className="absolute inset-0 z-10 bg-black/40 lg:hidden"
            onClick={() => {
              setShowProblem(false);
              setShowSide(false);
            }}
            aria-hidden="true"
            data-testid="drawer-backdrop"
          />
        )}

        {showProblem && (
          <>
            <div
              className="absolute inset-y-0 left-0 z-20 w-[min(380px,90vw)] shadow-xl lg:static lg:z-auto lg:shrink-0 lg:shadow-none"
              style={wide ? { width: layout.problemWidth } : undefined}
            >
              <PanelErrorBoundary name="problem">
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
                  onLoadStdin={loadExampleIntoStdin}
                  onClose={() => setShowProblem(false)}
                />
              </PanelErrorBoundary>
            </div>
            {wide && (
              <SplitHandle
                orientation="vertical"
                label="Resize problem panel"
                onDelta={(d) =>
                  updateLayout((l) => ({
                    ...l,
                    problemWidth: clamp(l.problemWidth + d, 260, 560),
                  }))
                }
                onReset={() =>
                  updateLayout((l) => ({ ...l, problemWidth: DEFAULT_LAYOUT.problemWidth }))
                }
              />
            )}
          </>
        )}

        <main className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-b border-panel-line bg-panel-raised px-3 py-1.5">
            <ToggleButton pressed={showProblem} onClick={toggleProblem}>
              Problem
            </ToggleButton>
            <LanguageSelect value={language} onChange={(l) => collab.meta.set('language', l)} />
            <Timer meta={collab.meta} />
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={copyCode}
                className="h-8 rounded-md px-2 text-xs font-medium text-slate-300 hover:bg-panel-line hover:text-white"
                title="Copy code to clipboard"
              >
                {copiedCode ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={downloadCode}
                className="hidden h-8 rounded-md px-2 text-xs font-medium text-slate-300 hover:bg-panel-line hover:text-white sm:inline-flex sm:items-center"
                title={`Download ${getLanguage(language)?.file ?? 'code'}`}
              >
                Download
              </button>
              <EditorSettingsPopover prefs={editorPrefs} onChange={updateEditorPrefs} />
              <Button
                variant="ghost"
                onClick={runTests}
                disabled={runner.busy || !problemSlug}
                className="h-8 text-slate-200 hover:bg-panel-line hover:text-white disabled:text-slate-400"
                title={
                  problemSlug
                    ? `Run the examples and hidden tests (${testShortcut})`
                    : 'Pick a problem first'
                }
                data-testid="run-tests-button"
              >
                Run tests
              </Button>
              <Button
                onClick={runCode}
                disabled={runner.busy}
                className="h-8"
                title={`Run the code (${runShortcut})`}
                data-testid="run-button"
              >
                {runner.busy ? 'Running…' : 'Run'}
              </Button>
              <ToggleButton pressed={showSide} onClick={toggleSide}>
                <span className="flex items-center gap-1.5">
                  {isHost ? 'Chat & notes' : 'Chat'}
                  {unreadChat > 0 && (
                    <span
                      className="rounded-full bg-marker-blue px-1.5 py-px text-[11px] font-bold text-white"
                      aria-label={`${unreadChat} unread messages`}
                    >
                      {unreadChat}
                    </span>
                  )}
                </span>
              </ToggleButton>
            </div>
          </div>

          <div ref={mainColumnRef} className="flex min-h-0 flex-1 flex-col">
            <div
              id="code-editor-region"
              className="min-h-0 bg-panel"
              style={{ flex: `${layout.editorRatio} 1 0%` }}
            >
              <PanelErrorBoundary name="editor">
                <CodeEditor
                  collab={collab}
                  language={language}
                  prefs={editorPrefs}
                  onRun={runCode}
                  onRunTests={runTests}
                />
              </PanelErrorBoundary>
            </div>

            <SplitHandle
              orientation="horizontal"
              label="Resize editor and output panes"
              onDelta={(d) => {
                const total = mainColumnRef.current?.clientHeight ?? 600;
                if (total <= 0) return;
                updateLayout((l) => ({
                  ...l,
                  editorRatio: clamp(l.editorRatio + d / total, 0.25, 0.8),
                }));
              }}
              onReset={() =>
                updateLayout((l) => ({ ...l, editorRatio: DEFAULT_LAYOUT.editorRatio }))
              }
            />

            <div
              className="flex min-h-0 flex-col bg-panel"
              style={{ flex: `${1 - layout.editorRatio} 1 0%` }}
            >
              {/* Below md (< 768px), switch between Output, Input (stdin), and Custom tests via tabs. */}
              <div
                className="flex items-center gap-1 border-b border-panel-line bg-panel-raised px-2 py-1 md:hidden"
                role="tablist"
                aria-label="Output and input"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={bottomTab === 'output'}
                  onClick={() => setBottomTab('output')}
                  className={`rounded px-2.5 py-1 text-xs font-medium ${
                    bottomTab === 'output'
                      ? 'bg-panel-line text-slate-100'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Output
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={bottomTab === 'stdin'}
                  onClick={() => {
                    setInputMode('stdin');
                    setBottomTab('stdin');
                  }}
                  className={`rounded px-2.5 py-1 text-xs font-medium ${
                    bottomTab === 'stdin'
                      ? 'bg-panel-line text-slate-100'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  data-testid="mobile-stdin-tab"
                >
                  Input (stdin)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={bottomTab === 'custom'}
                  onClick={() => {
                    setInputMode('custom');
                    setBottomTab('custom');
                  }}
                  className={`rounded px-2.5 py-1 text-xs font-medium ${
                    bottomTab === 'custom'
                      ? 'bg-panel-line text-slate-100'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  data-testid="mobile-custom-tab"
                >
                  Custom ({customTestEntries.length})
                </button>
              </div>

              <div className="flex min-h-0 flex-1">
                <div
                  className={`${
                    bottomTab === 'stdin' || bottomTab === 'custom'
                      ? 'flex w-full md:w-64'
                      : 'hidden md:flex md:w-64'
                  } shrink-0 flex-col border-panel-line md:border-r`}
                >
                  <div
                    className="hidden items-center gap-1 border-b border-panel-line bg-panel-raised px-2 py-1 md:flex"
                    role="tablist"
                    aria-label="Input mode"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={inputMode === 'stdin'}
                      onClick={() => setInputMode('stdin')}
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        inputMode === 'stdin'
                          ? 'bg-panel-line text-slate-100'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Input
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={inputMode === 'custom'}
                      onClick={() => setInputMode('custom')}
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        inputMode === 'custom'
                          ? 'bg-panel-line text-slate-100'
                          : 'text-slate-300 hover:text-white'
                      }`}
                      data-testid="custom-tests-tab"
                    >
                      Custom tests
                      {customTestEntries.length > 0 ? ` (${customTestEntries.length})` : ''}
                    </button>
                  </div>
                  <div className="min-h-0 flex-1">
                    {inputMode === 'custom' ? (
                      <PanelErrorBoundary name="custom tests">
                        <CustomTestsPanel
                          customTests={customTests}
                          examples={problem?.examples}
                          busy={runner.busy}
                          onRunCustom={runCustomTests}
                        />
                      </PanelErrorBoundary>
                    ) : (
                      <PanelErrorBoundary name="stdin">
                        <StdinBox meta={collab.meta} />
                      </PanelErrorBoundary>
                    )}
                  </div>
                </div>
                <div
                  className={`${bottomTab === 'output' ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col`}
                >
                  <PanelErrorBoundary name="output">
                    <OutputPanel
                      roomId={room.id}
                      running={runner.running}
                      busy={runner.busy}
                      latest={runner.latest}
                      localError={runner.localError}
                      synced={synced}
                      activeProblemSlug={problemSlug}
                      currentCodeSha256={codeHash}
                      shortcutHint={runShortcut}
                      onClear={runner.clearOutput}
                    />
                  </PanelErrorBoundary>
                </div>
              </div>
            </div>
          </div>
        </main>

        {showSide && (
          <>
            {wide && (
              <SplitHandle
                orientation="vertical"
                label="Resize chat and interviewer panel"
                onDelta={(d) =>
                  updateLayout((l) => ({
                    ...l,
                    sideWidth: clamp(l.sideWidth - d, 260, 480),
                  }))
                }
                onReset={() => updateLayout((l) => ({ ...l, sideWidth: DEFAULT_LAYOUT.sideWidth }))}
              />
            )}
            <aside
              className="absolute inset-y-0 right-0 z-20 flex w-[min(320px,90vw)] flex-col border-l border-board-edge bg-board shadow-xl lg:static lg:z-auto lg:shrink-0 lg:shadow-none"
              style={wide ? { width: layout.sideWidth } : undefined}
              aria-label={isHost ? 'Chat and interviewer tools' : 'Chat'}
            >
              <div className="flex items-center border-b border-board-edge">
                {isHost ? (
                  <div
                    className="flex flex-1"
                    role="tablist"
                    aria-label="Room tools"
                    onKeyDown={onTabKeyDown}
                  >
                    {(['chat', 'interviewer'] as const).map((tab) => (
                      <button
                        type="button"
                        key={tab}
                        id={`side-tab-${tab}`}
                        role="tab"
                        aria-selected={sideTab === tab}
                        aria-controls={`side-panel-${tab}`}
                        tabIndex={sideTab === tab ? 0 : -1}
                        onClick={() => setSideTab(tab)}
                        className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium ${
                          sideTab === tab
                            ? 'border-marker-blue text-ink'
                            : 'border-transparent text-ink-soft hover:text-ink'
                        }`}
                        data-testid={`tab-${tab}`}
                      >
                        {tab === 'chat' ? 'Chat' : 'Interviewer'}
                        {tab === 'chat' && unreadChat > 0 && (
                          <span className="rounded-full bg-marker-blue px-1.5 py-px text-[11px] font-bold text-white">
                            {unreadChat}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="flex-1 px-3 py-2 text-sm font-medium text-ink-soft">Chat</span>
                )}
                <button
                  type="button"
                  onClick={() => setShowSide(false)}
                  className="mr-1.5 flex size-8 shrink-0 items-center justify-center rounded-md text-base text-ink-soft hover:bg-board-edge/60 hover:text-ink lg:hidden"
                  aria-label="Close side panel"
                  data-testid="close-side-panel"
                >
                  ×
                </button>
              </div>
              <div
                id={isHost ? `side-panel-${sideTab}` : undefined}
                role={isHost ? 'tabpanel' : undefined}
                aria-labelledby={isHost ? `side-tab-${sideTab}` : undefined}
                className="min-h-0 flex-1"
              >
                <PanelErrorBoundary
                  name={isHost && sideTab === 'interviewer' ? 'interviewer' : 'chat'}
                >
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
                </PanelErrorBoundary>
              </div>
            </aside>
          </>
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
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`h-8 rounded-md px-2.5 text-sm font-medium ${
        pressed
          ? 'bg-panel-line text-slate-100'
          : 'text-slate-300 hover:bg-panel-line hover:text-white'
      }`}
    >
      {children}
    </button>
  );
}
