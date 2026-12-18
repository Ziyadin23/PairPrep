import { API_URL } from './config';

/** One round trip to `GET /time`: when it was sent and received (local clock), and the server's time. */
export interface ClockSample {
  sentAt: number;
  receivedAt: number;
  serverNow: number;
}

/**
 * Estimates how far the server's clock is ahead of this browser's, in ms.
 * Uses the sample with the shortest round trip, and assumes the server read
 * its clock halfway through it.
 */
export function estimateOffset(samples: ClockSample[]): number {
  const best = samples.reduce<ClockSample | null>(
    (a, b) => (!a || b.receivedAt - b.sentAt < a.receivedAt - a.sentAt ? b : a),
    null,
  );
  if (!best) return 0;
  return Math.round(best.serverNow - (best.sentAt + best.receivedAt) / 2);
}

let offsetMs = 0;
let synced = false;
let syncing: Promise<void> | null = null;
let onlineBound = false;

/**
 * The current time by the server's clock. Times shared between browsers (such
 * as the room timer) use this, so that clocks set differently still agree.
 * Until the first sync finishes it is the local clock.
 */
export function serverNow(): number {
  return Date.now() + offsetMs;
}

/** Measures the clock offset once per page load (retries after failure or reconnect). */
export function syncServerClock(sampleCount = 3): Promise<void> {
  if (!onlineBound && typeof window !== 'undefined') {
    onlineBound = true;
    window.addEventListener('online', () => {
      if (!synced) void syncServerClock(sampleCount);
    });
  }
  if (synced) return Promise.resolve();
  syncing ??= (async () => {
    const samples: ClockSample[] = [];
    for (let i = 0; i < sampleCount; i++) {
      try {
        const sentAt = Date.now();
        const res = await fetch(`${API_URL}/time`, { cache: 'no-store' });
        const receivedAt = Date.now();
        if (!res.ok) continue;
        const body = (await res.json()) as { now?: unknown };
        if (typeof body.now === 'number') samples.push({ sentAt, receivedAt, serverNow: body.now });
      } catch {
        // Keep whatever samples we have.
      }
    }
    if (samples.length > 0) {
      offsetMs = estimateOffset(samples);
      synced = true;
    } else {
      // Allow the next caller or reconnect event to try again.
      syncing = null;
    }
  })();
  return syncing;
}
