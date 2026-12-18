'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from './api';
import { NotesSaver, type SaveState } from './notesSaver';

export interface HostNotes {
  /** null until loaded (kept null if initial load fails so existing server notes aren't clobbered). */
  content: string | null;
  state: SaveState;
  loadError: boolean;
  change: (content: string) => void;
  retryLoad: () => void;
  retrySave: () => void;
}

/**
 * The host's private notes. Kept by the room workspace rather than the
 * interviewer panel, so switching tabs or closing the side panel neither
 * reloads stale notes nor drops a save that has not been sent yet.
 */
export function useHostNotes(
  roomId: string,
  token: string,
  enabled: boolean,
  onUnauthorized?: () => void,
): HostNotes {
  const [content, setContent] = useState<string | null>(null);
  const [state, setState] = useState<SaveState>('idle');
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const saver = useRef<NotesSaver | null>(null);
  const onUnauthorizedRef = useRef(onUnauthorized);
  useEffect(() => {
    onUnauthorizedRef.current = onUnauthorized;
  }, [onUnauthorized]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const s = new NotesSaver(
      (text, { keepalive }) => api.saveNotes(roomId, token, text, { keepalive }),
      (next) => active && setState(next),
      700,
      (err) => {
        if (err instanceof ApiError && err.status === 401) onUnauthorizedRef.current?.();
      },
    );
    saver.current = s;
    setContent(null);
    setState('idle');
    setLoadError(false);

    const load = () => {
      setLoadError(false);
      api.getNotes(roomId, token).then(
        (n) => {
          if (!active) return;
          setLoadError(false);
          if (!s.pending) setContent(n.content);
        },
        (err: unknown) => {
          if (!active) return;
          if (err instanceof ApiError && err.status === 401) onUnauthorizedRef.current?.();
          // Keep content null so the host does not accidentally overwrite saved notes.
          setLoadError(true);
          setState('error');
        },
      );
    };
    load();

    // Send unsaved notes when the page is closed or hidden.
    const onHide = () => s.flush(true);
    const onOnline = () => s.flush(false);
    window.addEventListener('pagehide', onHide);
    window.addEventListener('online', onOnline);
    return () => {
      active = false;
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('online', onOnline);
      s.stop();
      if (saver.current === s) saver.current = null;
    };
  }, [roomId, token, enabled, loadAttempt]);

  const change = useCallback((next: string) => {
    setContent(next);
    saver.current?.change(next);
  }, []);

  const retryLoad = useCallback(() => {
    setLoadAttempt((n) => n + 1);
  }, []);

  const retrySave = useCallback(() => {
    saver.current?.flush(false);
  }, []);

  return { content, state, loadError, change, retryLoad, retrySave };
}
