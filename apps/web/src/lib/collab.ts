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

export type RoomCloseReason = 'full' | 'not-found' | 'rate-limited' | 'unavailable' | 'busy';

export interface CollabSession {
  doc: Y.Doc;
  provider: WebsocketProvider;
  awareness: Awareness;
  /** The editor buffer. */
  code: Y.Text;
  /** Language, problem, timer. */
  meta: Y.Map<unknown>;
  /** Refreshes the auth token / presence in place without destroying the editor or Y.Doc. */
  updateSession(token: string, user: PresenceUser): void;
  /** Re-enables WebSocket connection after a transient server close. */
  reconnect(): void;
  destroy(): void;
}

/** Close codes sent by the realtime server. */
const CLOSE_RATE_LIMITED = 1008;
const CLOSE_UNAVAILABLE = 1011;
/** The room already has as many connections as it allows. */
const CLOSE_BUSY = 1013;
const CLOSE_UNAUTHORIZED = 4401;
const CLOSE_NOT_FOUND = 4404;
const CLOSE_ROOM_FULL = 4413;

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
  onCloseReason?: (reason: RoomCloseReason) => void;
}): CollabSession {
  const doc = new Y.Doc();
  const local = new IndexeddbPersistence(`pairprep:${options.roomId}`, doc);
  const provider = new WebsocketProvider(realtimeUrl(), options.roomId, doc, {
    // `room` lets the load balancer send everyone in a room to the same instance.
    params: { room: options.roomId, token: options.token },
  });
  provider.awareness.setLocalStateField('user', options.user);

  provider.on('connection-close', (event) => {
    const code = event?.code;
    if (code === CLOSE_UNAUTHORIZED) {
      provider.shouldConnect = false;
      options.onUnauthorized();
    } else if (code === CLOSE_ROOM_FULL) {
      provider.shouldConnect = false;
      options.onCloseReason?.('full');
    } else if (code === CLOSE_NOT_FOUND) {
      provider.shouldConnect = false;
      options.onCloseReason?.('not-found');
    } else if (code === CLOSE_RATE_LIMITED) {
      provider.shouldConnect = false;
      options.onCloseReason?.('rate-limited');
    } else if (code === CLOSE_UNAVAILABLE) {
      options.onCloseReason?.('unavailable');
    } else if (code === CLOSE_BUSY) {
      // The provider keeps trying, so the person gets in when someone leaves.
      options.onCloseReason?.('busy');
    }
  });

  if (EXPOSE_FOR_TESTS) window.__pairprep = { doc, provider };

  return {
    doc,
    provider,
    awareness: provider.awareness,
    code: doc.getText('code'),
    meta: doc.getMap('meta'),
    updateSession(token: string, user: PresenceUser) {
      provider.params = { ...provider.params, room: options.roomId, token };
      provider.awareness.setLocalStateField('user', user);
      provider.disconnect();
      provider.connect();
    },
    reconnect() {
      provider.connect();
    },
    destroy() {
      provider.awareness.setLocalState(null);
      provider.destroy();
      void local.destroy();
      doc.destroy();
      if (window.__pairprep?.doc === doc) delete window.__pairprep;
    },
  };
}
