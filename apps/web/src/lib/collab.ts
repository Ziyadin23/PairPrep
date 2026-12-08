import type { Role } from '@pairprep/shared';
import { IndexeddbPersistence } from 'y-indexeddb';
import type { Awareness } from 'y-protocols/awareness';
import { WebsocketProvider } from 'y-websocket';
import * as Y from 'yjs';
import { realtimeUrl } from './config';

/** Presence each client publishes through the awareness protocol. */
export interface PresenceUser {
  id: string;
  name: string;
  color: string;
  role: Role;
}

export interface CollabSession {
  doc: Y.Doc;
  provider: WebsocketProvider;
  awareness: Awareness;
  /** The editor buffer. */
  code: Y.Text;
  /** Language, problem, timer. */
  meta: Y.Map<unknown>;
  destroy(): void;
}

/** Close code the realtime server sends for a missing, invalid or expired token. */
const CLOSE_UNAUTHORIZED = 4401;

declare global {
  interface Window {
    /**
     * Handle used by end-to-end tests (to simulate network loss and read the
     * document). Set only in builds made with NEXT_PUBLIC_E2E=1.
     */
    __pairprep?: { doc: Y.Doc; provider: WebsocketProvider };
  }
}

const EXPOSE_FOR_TESTS = process.env.NEXT_PUBLIC_E2E === '1';

/**
 * Connects to a room's shared document. Edits are kept in IndexedDB too, so a
 * reload while offline does not lose them; the server merges them on reconnect.
 */
export function createCollabSession(options: {
  roomId: string;
  token: string;
  user: PresenceUser;
  onUnauthorized: () => void;
}): CollabSession {
  const doc = new Y.Doc();
  const local = new IndexeddbPersistence(`pairprep:${options.roomId}`, doc);
  const provider = new WebsocketProvider(realtimeUrl(), options.roomId, doc, {
    // `room` lets the load balancer send everyone in a room to the same instance.
    params: { room: options.roomId, token: options.token },
  });
  provider.awareness.setLocalStateField('user', options.user);

  provider.on('connection-close', (event) => {
    if (event?.code === CLOSE_UNAUTHORIZED) {
      provider.shouldConnect = false;
      options.onUnauthorized();
    }
  });

  if (EXPOSE_FOR_TESTS) window.__pairprep = { doc, provider };

  return {
    doc,
    provider,
    awareness: provider.awareness,
    code: doc.getText('code'),
    meta: doc.getMap('meta'),
    destroy() {
      provider.awareness.setLocalState(null);
      provider.destroy();
      void local.destroy();
      doc.destroy();
      if (window.__pairprep?.doc === doc) delete window.__pairprep;
    },
  };
}
