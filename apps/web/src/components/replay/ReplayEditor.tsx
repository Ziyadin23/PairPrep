'use client';

import { getLanguage } from '@pairprep/shared';
import { useEffect, useRef, useState } from 'react';
import { minimalEdit } from '@/lib/replay';
import type { monaco as MonacoNamespace } from '../editor/monaco';

type Monaco = typeof MonacoNamespace;
type Editor = ReturnType<Monaco['editor']['create']>;

/**
 * Read-only Monaco for playback. Each new frame is applied as the smallest
 * possible edit, so the view doesn't jump while the code is being "typed".
 */
export function ReplayEditor({ text, language }: { text: string; language: string | undefined }) {
  const container = useRef<HTMLDivElement>(null);
  const [instance, setInstance] = useState<{ monaco: Monaco; editor: Editor } | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let disposed = false;
    let editor: Editor | undefined;
    void import('../editor/monaco').then(
      ({ monaco }) => {
        if (disposed || !container.current) return;
        const fontFamily =
          getComputedStyle(document.documentElement)
            .getPropertyValue('--font-red-hat-mono')
            .trim() || 'monospace';
        editor = monaco.editor.create(container.current, {
          value: '',
          theme: 'pairprep-ink',
          readOnly: true,
          automaticLayout: true,
          fontFamily,
          fontSize: 14,
          lineHeight: 22,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          padding: { top: 14, bottom: 14 },
          ariaLabel: 'Replayed code',
        });
        // Windows would use CRLF, which shifts the positions of every edit.
        editor.getModel()?.setEOL(monaco.editor.EndOfLineSequence.LF);
        void document.fonts?.ready.then(() => {
          if (!disposed) monaco.editor.remeasureFonts();
        });
        setInstance({ monaco, editor });
      },
      () => {
        if (!disposed) setLoadError(true);
      },
    );
    return () => {
      disposed = true;
      editor?.dispose();
    };
  }, []);

  useEffect(() => {
    const model = instance?.editor.getModel();
    if (!instance || !model) return;
    const { start, end, text: inserted } = minimalEdit(model.getValue(), text);
    if (start === end && !inserted) return;
    const from = model.getPositionAt(start);
    const to = model.getPositionAt(end);
    model.applyEdits([
      {
        range: new instance.monaco.Range(from.lineNumber, from.column, to.lineNumber, to.column),
        text: inserted,
      },
    ]);
    instance.editor.revealPositionInCenterIfOutsideViewport(
      model.getPositionAt(start + inserted.length),
    );
  }, [instance, text]);

  useEffect(() => {
    const model = instance?.editor.getModel();
    if (!instance || !model) return;
    instance.monaco.editor.setModelLanguage(
      model,
      getLanguage(language ?? '')?.monaco ?? 'plaintext',
    );
  }, [instance, language]);

  return (
    <div className="relative h-full min-h-0 w-full" data-testid="replay-editor">
      {loadError ? (
        <div
          role="alert"
          className="flex h-full items-center justify-center p-4 text-sm text-slate-300"
        >
          Could not load the replay editor. Reload to try again.
        </div>
      ) : (
        <div ref={container} className="absolute inset-0" />
      )}
    </div>
  );
}
