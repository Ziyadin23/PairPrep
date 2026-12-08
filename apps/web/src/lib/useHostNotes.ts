'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { NotesSaver, type SaveState } from './notesSaver';

export interface HostNotes {
  /** null until loaded. */
  content: string | null;
  state: SaveState;
  change: (content: string) => void;
}

/**
 * The host's private notes. Kept by the room workspace rather than the
 * interviewer panel, so switching tabs or closing the side panel neither
 * reloads stale notes nor drops a save that has not been sent yet.
 */
export function useHostNotes(roomId: string, token: string, enabled: boolean): HostNotes {
  const [content, setContent] = useState<string | null>(null);
  const [state, setState] = useState<SaveState>('idle');
  const saver = useRef<NotesSaver | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const s = new NotesSaver(
      (text, { keepalive }) => api.saveNotes(roomId, token, text, { keepalive }),
      (next) => active && setState(next),
    );
    saver.current = s;
    setContent(null);
    setState('idle');
    api.getNotes(roomId, token).then(
      (n) => active && !s.pending && setContent(n.content),
      () => {
        if (!active) return;
        setContent((c) => c ?? '');
        setState('error');
      },
    );
    // Send unsaved notes when the page is closed or hidden.
    const onHide = () => s.flush(true);
    window.addEventListener('pagehide', onHide);
    return () => {
      active = false;
      window.removeEventListener('pagehide', onHide);
      s.flush(true);
      if (saver.current === s) saver.current = null;
    };
  }, [roomId, token, enabled]);

  const change = useCallback((next: string) => {
    setContent(next);
    saver.current?.change(next);
  }, []);

  return { content, state, change };
}
