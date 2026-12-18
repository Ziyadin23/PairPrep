'use client';

import { useEffect, useState } from 'react';

type ThemeMode = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'pairprep:theme';
const ORDER: ThemeMode[] = ['system', 'light', 'dark'];
const LABELS: Record<ThemeMode, string> = {
  system: 'Auto',
  light: 'Light',
  dark: 'Dark',
};

function applyTheme(mode: ThemeMode) {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = mode === 'dark' || (mode === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', dark);
}

/** Cycles Light / Dark / System workspace theme and persists the choice in localStorage. */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const [mode, setMode] = useState<ThemeMode>('system');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        setMode(saved);
        applyTheme(saved);
      }
    } catch {
      // Ignore storage errors.
    }
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (mode === 'system') applyTheme('system');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [mode]);

  function cycle() {
    const next = ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length]!;
    setMode(next);
    applyTheme(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors.
    }
  }

  return (
    <button
      type="button"
      onClick={cycle}
      className={`rounded-md border border-board-edge bg-surface px-2.5 py-1 text-xs font-medium text-ink-soft hover:border-ink-faint hover:text-ink ${className}`}
      title={`Theme: ${LABELS[mode]} (click to switch)`}
      aria-label={`Color theme: ${LABELS[mode]}. Switch theme.`}
      data-testid="theme-toggle"
    >
      Theme: {LABELS[mode]}
    </button>
  );
}
