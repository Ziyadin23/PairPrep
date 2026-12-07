'use client';

import { getLanguage, type LanguageId } from '@pairprep/shared';
import { useEffect, useRef, useState } from 'react';
import type { CollabSession } from '@/lib/collab';
import type { monaco as MonacoNamespace } from './monaco';

type Monaco = typeof MonacoNamespace;
type Editor = ReturnType<Monaco['editor']['create']>;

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
  onRun,
}: {
  collab: Pick<CollabSession, 'code' | 'awareness'>;
  language: LanguageId;
  readOnly?: boolean;
  /** Called on Ctrl/Cmd+Enter. */
  onRun?: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const onRunRef = useRef(onRun);
  useEffect(() => {
    onRunRef.current = onRun;
  }, [onRun]);
  const [instance, setInstance] = useState<{ monaco: Monaco; editor: Editor } | null>(null);

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    void (async () => {
      const [{ monaco }, { MonacoBinding }] = await Promise.all([
        import('./monaco'),
        import('y-monaco'),
      ]);
      if (disposed || !container.current) return;
      const fontFamily =
        getComputedStyle(document.documentElement).getPropertyValue('--font-red-hat-mono').trim() ||
        'monospace';
      const editor = monaco.editor.create(container.current, {
        value: '',
        language: getLanguage(language)?.monaco ?? 'plaintext',
        theme: 'pairprep-ink',
        automaticLayout: true,
        fontFamily,
        fontSize: 14,
        lineHeight: 22,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        padding: { top: 14, bottom: 14 },
        renderLineHighlight: 'line',
        readOnly,
        placeholder: readOnly
          ? undefined
          : 'Start typing. Everyone in the room sees your code as you write it.',
        ariaLabel: 'Shared code editor',
      });
      const model = editor.getModel()!;
      model.setEOL(monaco.editor.EndOfLineSequence.LF);
      const binding = new MonacoBinding(collab.code, model, new Set([editor]), collab.awareness);
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => onRunRef.current?.());
      setInstance({ monaco, editor });
      cleanup = () => {
        binding.destroy();
        editor.dispose();
      };
    })();
    return () => {
      disposed = true;
      cleanup();
      setInstance(null);
    };
    // The editor is created once per shared document; language and readOnly are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collab.code, collab.awareness]);

  useEffect(() => {
    if (!instance) return;
    const model = instance.editor.getModel();
    if (!model) return;
    instance.monaco.editor.setModelLanguage(model, getLanguage(language)?.monaco ?? 'plaintext');
    model.updateOptions(INDENT[language]);
  }, [instance, language]);

  useEffect(() => {
    instance?.editor.updateOptions({ readOnly });
  }, [instance, readOnly]);

  return (
    <div className="relative h-full min-h-0 w-full" data-testid="code-editor">
      <div ref={container} className="absolute inset-0" />
    </div>
  );
}
