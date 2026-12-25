'use client';

import { getLanguage, type LanguageId } from '@pairprep/shared';
import { useEffect, useRef, useState } from 'react';
import * as Y from 'yjs';
import type { CollabSession } from '@/lib/collab';
import type { EditorPrefs } from '@/lib/editorPrefs';
import { isApplePlatform } from '@/lib/platform';
import type { monaco as MonacoNamespace } from './monaco';

type Monaco = typeof MonacoNamespace;
type Editor = ReturnType<Monaco['editor']['create']>;

const PLACEHOLDER = 'Start typing. Everyone in the room sees your code as you write it.';

/** Indentation people expect in each language. */
const INDENT: Record<LanguageId, { tabSize: number; insertSpaces: boolean }> = {
  javascript: { tabSize: 2, insertSpaces: true },
  typescript: { tabSize: 2, insertSpaces: true },
  python: { tabSize: 4, insertSpaces: true },
  java: { tabSize: 4, insertSpaces: true },
  cpp: { tabSize: 4, insertSpaces: true },
  go: { tabSize: 4, insertSpaces: false },
};

/**
 * Monaco bound to the room's shared `code` text with y-monaco. Remote cursors
 * and selections come from awareness (see RemoteCursorStyles for their colours).
 */
export function CodeEditor({
  collab,
  language,
  readOnly = false,
  prefs,
  onRun,
  onRunTests,
}: {
  collab: Pick<CollabSession, 'code' | 'awareness'>;
  language: LanguageId;
  readOnly?: boolean;
  prefs?: EditorPrefs;
  /** Called on Ctrl/Cmd+Enter. */
  onRun?: () => void;
  /** Called on Ctrl/Cmd+Shift+Enter. */
  onRunTests?: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const onRunRef = useRef(onRun);
  const onRunTestsRef = useRef(onRunTests);
  useEffect(() => {
    onRunRef.current = onRun;
    onRunTestsRef.current = onRunTests;
  }, [onRun, onRunTests]);
  const [instance, setInstance] = useState<{ monaco: Monaco; editor: Editor } | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    setLoadError(false);
    void (async () => {
      try {
        const [{ monaco }, { MonacoBinding }] = await Promise.all([
          import('./monaco'),
          import('y-monaco'),
        ]);
        if (disposed || !container.current) return;
        const fontFamily =
          getComputedStyle(document.documentElement)
            .getPropertyValue('--font-red-hat-mono')
            .trim() || 'monospace';
        const fontSize = prefs?.fontSize ?? 14;
        const editor = monaco.editor.create(container.current, {
          value: '',
          language: getLanguage(language)?.monaco ?? 'plaintext',
          theme: prefs?.editorTheme === 'light' ? 'pairprep-light' : 'pairprep-ink',
          automaticLayout: true,
          fontFamily,
          fontSize,
          lineHeight: Math.round(fontSize * 1.55),
          wordWrap: prefs?.wordWrap ? 'on' : 'off',
          lineNumbers: prefs?.lineNumbers === false ? 'off' : 'on',
          quickSuggestions:
            prefs?.autocomplete === false
              ? false
              : { other: true, comments: false, strings: false },
          suggestOnTriggerCharacters: prefs?.autocomplete !== false,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          padding: { top: 22, bottom: 14 },
          renderLineHighlight: 'line',
          // Only accept word suggestions on Enter when they actually change the text.
          acceptSuggestionOnEnter: 'smart',
          readOnly,
          placeholder: readOnly ? undefined : PLACEHOLDER,
          ariaLabel: 'Shared code editor',
        });
        const model = editor.getModel()!;
        model.setEOL(monaco.editor.EndOfLineSequence.LF);
        const binding = new MonacoBinding(collab.code, model, new Set([editor]), collab.awareness);
        const undoManager = new Y.UndoManager(collab.code, {
          trackedOrigins: new Set([binding]),
        });
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyZ, () => {
          if (!editor.getOption(monaco.editor.EditorOption.readOnly)) undoManager.undo();
        });
        const redo = () => {
          if (!editor.getOption(monaco.editor.EditorOption.readOnly)) undoManager.redo();
        };
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyZ, redo);
        // The usual redo shortcut on Windows and Linux. On a Mac, Cmd+Y belongs to the browser.
        if (!isApplePlatform()) {
          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyY, redo);
        }
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => onRunRef.current?.());
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter, () =>
          onRunTestsRef.current?.(),
        );
        // Re-measure character widths once the self-hosted webfont finishes loading.
        void document.fonts?.ready.then(() => {
          if (!disposed) monaco.editor.remeasureFonts();
        });
        setInstance({ monaco, editor });
        cleanup = () => {
          undoManager.destroy();
          binding.destroy();
          editor.dispose();
        };
      } catch {
        if (!disposed) setLoadError(true);
      }
    })();
    return () => {
      disposed = true;
      cleanup();
      setInstance(null);
    };
    // The editor is created once per shared document; language, readOnly and prefs are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collab.code, collab.awareness]);

  useEffect(() => {
    if (!instance) return;
    const model = instance.editor.getModel();
    if (!model) return;
    instance.monaco.editor.setModelLanguage(model, getLanguage(language)?.monaco ?? 'plaintext');
    const langIndent = INDENT[language];
    model.updateOptions(
      prefs?.tabSize && prefs.tabSize !== 'auto'
        ? { tabSize: prefs.tabSize, insertSpaces: langIndent.insertSpaces }
        : langIndent,
    );
  }, [instance, language, prefs?.tabSize]);

  useEffect(() => {
    instance?.editor.updateOptions({
      readOnly,
      placeholder: readOnly ? undefined : PLACEHOLDER,
    });
  }, [instance, readOnly]);

  useEffect(() => {
    if (!instance || !prefs) return;
    instance.editor.updateOptions({
      theme: prefs.editorTheme === 'light' ? 'pairprep-light' : 'pairprep-ink',
      fontSize: prefs.fontSize,
      lineHeight: Math.round(prefs.fontSize * 1.55),
      wordWrap: prefs.wordWrap ? 'on' : 'off',
      lineNumbers: prefs.lineNumbers ? 'on' : 'off',
      quickSuggestions: prefs.autocomplete
        ? { other: true, comments: false, strings: false }
        : false,
      suggestOnTriggerCharacters: prefs.autocomplete,
    });
  }, [instance, prefs]);

  return (
    <div className="relative h-full min-h-0 w-full" data-testid="code-editor">
      {loadError ? (
        <div
          role="alert"
          className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-slate-300"
        >
          <p>Could not load the code editor. Check your connection and reload the page.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md bg-marker-blue px-3 py-1.5 text-xs font-semibold text-white"
          >
            Reload
          </button>
        </div>
      ) : (
        <div ref={container} className="absolute inset-0" />
      )}
    </div>
  );
}
