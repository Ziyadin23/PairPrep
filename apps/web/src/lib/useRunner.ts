'use client';

import type {
  JoinRoomResponse,
  LanguageId,
  RunResult,
  SharedOutput,
  SubmissionResult,
} from '@pairprep/shared';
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
    async <T extends RunResult | SubmissionResult>(
      kind: 'run' | 'test',
      language: LanguageId,
      call: () => Promise<T>,
    ) => {
      const by = session.participant.name;
      output.set('running', { by, at: Date.now(), kind } satisfies RunningState);
      let next: SharedOutput;
      try {
        const result = await call();
        next =
          kind === 'run'
            ? { kind: 'run', by, at: Date.now(), language, result: result as RunResult }
            : { kind: 'test', by, at: Date.now(), language, result: result as SubmissionResult };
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
