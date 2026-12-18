'use client';

import { useCallback, useEffect, useState } from 'react';

export interface EditorPrefs {
  fontSize: number;
  wordWrap: boolean;
  tabSize: 'auto' | 2 | 4;
  autocomplete: boolean;
  lineNumbers: boolean;
  editorTheme: 'dark' | 'light';
}

export const DEFAULT_EDITOR_PREFS: EditorPrefs = {
  fontSize: 14,
  wordWrap: false,
  tabSize: 'auto',
  autocomplete: true,
  lineNumbers: true,
  editorTheme: 'dark',
};

const STORAGE_KEY = 'pairprep:editor-prefs';

export function loadEditorPrefs(): EditorPrefs {
  if (typeof window === 'undefined') return DEFAULT_EDITOR_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_EDITOR_PREFS;
    const parsed = JSON.parse(raw) as Partial<EditorPrefs>;
    const fontSize =
      typeof parsed.fontSize === 'number' && parsed.fontSize >= 12 && parsed.fontSize <= 22
        ? Math.round(parsed.fontSize)
        : DEFAULT_EDITOR_PREFS.fontSize;
    const tabSize =
      parsed.tabSize === 2 || parsed.tabSize === 4 || parsed.tabSize === 'auto'
        ? parsed.tabSize
        : DEFAULT_EDITOR_PREFS.tabSize;
    return {
      fontSize,
      wordWrap:
        typeof parsed.wordWrap === 'boolean' ? parsed.wordWrap : DEFAULT_EDITOR_PREFS.wordWrap,
      tabSize,
      autocomplete:
        typeof parsed.autocomplete === 'boolean'
          ? parsed.autocomplete
          : DEFAULT_EDITOR_PREFS.autocomplete,
      lineNumbers:
        typeof parsed.lineNumbers === 'boolean'
          ? parsed.lineNumbers
          : DEFAULT_EDITOR_PREFS.lineNumbers,
      editorTheme: parsed.editorTheme === 'light' ? 'light' : 'dark',
    };
  } catch {
    return DEFAULT_EDITOR_PREFS;
  }
}

export function saveEditorPrefs(prefs: EditorPrefs): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors.
  }
}

export function useEditorPrefs(): [EditorPrefs, (patch: Partial<EditorPrefs>) => void] {
  const [prefs, setPrefs] = useState<EditorPrefs>(DEFAULT_EDITOR_PREFS);

  useEffect(() => {
    setPrefs(loadEditorPrefs());
  }, []);

  const update = useCallback((patch: Partial<EditorPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveEditorPrefs(next);
      return next;
    });
  }, []);

  return [prefs, update];
}
