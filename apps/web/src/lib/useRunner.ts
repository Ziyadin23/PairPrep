'use client';

import type { JoinRoomResponse, SharedOutput, SignedPayload } from '@pairprep/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import type * as Y from 'yjs';
import { ApiError } from './api';
import { isRunBusy, runBusyRemainingMs, type RunningState } from './runState';
import { serverNow, syncServerClock } from './serverClock';
import { useYMapValue } from './yhooks';

export type { RunningState };

/**
 * Runs code and publishes verified results to the room's shared `output` map,
 * while keeping client-local errors (offline, rate limit, size limit, auth) local
 * so they don't wipe out the room's last valid output.
 */
export function useRunner(options: {
  output: Y.Map<unknown>;
  session: JoinRoomResponse;
  onUnauthorized: () => void;
}) {
  const { output, session, onUnauthorized } = options;
  const onUnauthorizedRef = useRef(onUnauthorized);
  useEffect(() => {
    onUnauthorizedRef.current = onUnauthorized;
  }, [onUnauthorized]);

  const running = useYMapValue<RunningState>(output, 'running');
  const latest = useYMapValue<SharedOutput>(output, 'latest');
  const [localError, setLocalError] = useState<string | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    void syncServerClock().then(() => setTick((t) => t + 1));
  }, []);

  const now = serverNow();
  const remaining = runBusyRemainingMs(running, now);
  const busy = isRunBusy(running, now);

  // Re-check automatically when an abandoned run's staleness window expires.
  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => setTick((t) => t + 1), remaining + 25);
    return () => window.clearTimeout(timer);
  }, [running?.at, remaining]);

  const execute = useCallback(
    async (kind: 'run' | 'test', call: () => Promise<{ signed: SignedPayload }>) => {
      const by = session.participant.name;
      setLocalError(null);
      if (output.doc) {
        output.set('running', { by, at: serverNow(), kind } satisfies RunningState);
      }
      try {
        // Only the API's signed copy goes into the room: browsers show a
        // result only if its signature checks out.
        const { signed } = await call();
        const next: SharedOutput = { kind: 'result', signed };
        output.doc?.transact(() => {
          output.set('latest', next);
          output.delete('running');
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) onUnauthorizedRef.current();
        const message = describeError(err);
        // Keep client-local errors local instead of clobbering the room's shared output.
        setLocalError(message);
        if (output.doc) {
          output.delete('running');
        }
      }
    },
    [output, session.participant.name],
  );

  const clearOutput = useCallback(() => {
    setLocalError(null);
    if (output.doc) output.delete('latest');
  }, [output]);

  return { busy, running, latest, localError, clearOutput, execute };
}

function describeError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 429) {
      return `Too many runs in a short time. Try again in ${err.retryAfterSeconds ?? 'a few'} seconds.`;
    }
    return err.message;
  }
  return 'The run did not complete. Try again.';
}
