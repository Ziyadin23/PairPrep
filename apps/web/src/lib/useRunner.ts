'use client';

import type { JoinRoomResponse, SharedOutput, SignedPayload } from '@pairprep/shared';
import { useCallback } from 'react';
import type * as Y from 'yjs';
import { ApiError } from './api';
import { useYMapValue } from './yhooks';

/** A run in progress, shared so that everyone sees the Run button is busy. */
export interface RunningState {
  by: string;
  at: number;
  kind: 'run' | 'test';
}

/** A run that has not finished after this long is treated as abandoned (for example, a closed tab). */
const STALE_RUN_MS = 120_000;

/**
 * Runs code and publishes the result to the room's shared `output` map, so the
 * output panel shows the same thing for everyone.
 */
export function useRunner(options: {
  output: Y.Map<unknown>;
  session: JoinRoomResponse;
  onUnauthorized: () => void;
}) {
  const { output, session, onUnauthorized } = options;
  const running = useYMapValue<RunningState>(output, 'running');
  const latest = useYMapValue<SharedOutput>(output, 'latest');
  const busy = !!running && Date.now() - running.at < STALE_RUN_MS;

  const execute = useCallback(
    async (kind: 'run' | 'test', call: () => Promise<{ signed: SignedPayload }>) => {
      const by = session.participant.name;
      output.set('running', { by, at: Date.now(), kind } satisfies RunningState);
      let next: SharedOutput;
      try {
        // Only the API's signed copy goes into the room: browsers show a
        // result only if its signature checks out.
        const { signed } = await call();
        next = { kind: 'result', signed };
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) onUnauthorized();
        next = { kind: 'error', by, at: Date.now(), message: describeError(err) };
      }
      output.doc!.transact(() => {
        output.set('latest', next);
        output.delete('running');
      });
    },
    [output, session.participant.name, onUnauthorized],
  );

  return { busy, running, latest, execute };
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
