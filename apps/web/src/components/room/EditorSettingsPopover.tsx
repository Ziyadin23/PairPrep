'use client';

import { useEffect, useRef, useState } from 'react';
import type { EditorPrefs } from '@/lib/editorPrefs';

/** Compact popover for local editor preferences (font size, wrap, tab size, autocomplete, theme). */
export function EditorSettingsPopover({
  prefs,
  onChange,
}: {
  prefs: EditorPrefs;
  onChange: (patch: Partial<EditorPrefs>) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
        className={`h-8 rounded-md px-2 text-xs font-medium ${
          open
            ? 'bg-panel-line text-slate-100'
            : 'text-slate-300 hover:bg-panel-line hover:text-white'
        }`}
        title="Editor settings"
        data-testid="editor-settings-button"
      >
        Editor
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Editor settings"
          className="absolute top-full left-0 z-30 md:right-0 md:left-auto mt-1.5 flex w-64 flex-col gap-3 rounded-lg border border-panel-line bg-panel-raised p-3 text-xs text-slate-200 shadow-xl"
          data-testid="editor-settings-popover"
        >
          <div className="flex items-center justify-between gap-2">
            <span>Font size</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Decrease font size"
                onClick={() => onChange({ fontSize: Math.max(12, prefs.fontSize - 1) })}
                className="flex size-6 items-center justify-center rounded border border-panel-line bg-panel hover:bg-panel-line"
              >
                −
              </button>
              <span className="w-8 text-center font-mono tabular-nums">{prefs.fontSize}px</span>
              <button
                type="button"
                aria-label="Increase font size"
                onClick={() => onChange({ fontSize: Math.min(22, prefs.fontSize + 1) })}
                className="flex size-6 items-center justify-center rounded border border-panel-line bg-panel hover:bg-panel-line"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label htmlFor="pref-tab-size">Tab size</label>
            <select
              id="pref-tab-size"
              value={String(prefs.tabSize)}
              onChange={(e) => {
                const v = e.target.value;
                onChange({ tabSize: v === 'auto' ? 'auto' : (Number(v) as 2 | 4) });
              }}
              className="h-7 rounded border border-panel-line bg-panel px-2 text-xs text-slate-100"
            >
              <option value="auto">Auto</option>
              <option value="2">2 spaces</option>
              <option value="4">4 spaces</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label htmlFor="pref-editor-theme">Editor colors</label>
            <select
              id="pref-editor-theme"
              value={prefs.editorTheme}
              onChange={(e) => onChange({ editorTheme: e.target.value as 'dark' | 'light' })}
              className="h-7 rounded border border-panel-line bg-panel px-2 text-xs text-slate-100"
            >
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </select>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-2">
            <span>Word wrap</span>
            <input
              type="checkbox"
              checked={prefs.wordWrap}
              onChange={(e) => onChange({ wordWrap: e.target.checked })}
              className="accent-marker-blue"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-2">
            <span>Autocomplete</span>
            <input
              type="checkbox"
              checked={prefs.autocomplete}
              onChange={(e) => onChange({ autocomplete: e.target.checked })}
              className="accent-marker-blue"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-2">
            <span>Line numbers</span>
            <input
              type="checkbox"
              checked={prefs.lineNumbers}
              onChange={(e) => onChange({ lineNumbers: e.target.checked })}
              className="accent-marker-blue"
            />
          </label>
        </div>
      )}
    </div>
  );
}
