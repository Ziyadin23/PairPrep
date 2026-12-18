'use client';

import type { HintAttestation, ResultAttestation } from '@pairprep/shared';
import { useEffect, useState } from 'react';
import { verifySigned } from './signed';

export type Verified<T> =
  | { status: 'checking' }
  | { status: 'valid'; value: T }
  | { status: 'invalid' }
  | { status: 'unavailable' };

/** Increments whenever the browser regains network connectivity. */
function useOnlineTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    window.addEventListener('online', bump);
    return () => window.removeEventListener('online', bump);
  }, []);
  return tick;
}

/**
 * A run or test result from the shared output, if the API signed it for this
 * room. Automatically retries verification when connectivity returns.
 */
export function useVerifiedResult(
  signed: unknown,
  roomId: string,
  synced = true,
): Verified<ResultAttestation> {
  const onlineTick = useOnlineTick();
  const [state, setState] = useState<{ signed: unknown; verified: Verified<ResultAttestation> }>({
    signed: undefined,
    verified: { status: 'checking' },
  });
  useEffect(() => {
    let active = true;
    verifySigned<ResultAttestation>(signed).then(
      (value) => {
        if (!active) return;
        const ok =
          value?.v === 1 &&
          (value.type === 'run' || value.type === 'test' || value.type === 'custom-test') &&
          value.rid === roomId;
        setState({ signed, verified: ok ? { status: 'valid', value } : { status: 'invalid' } });
      },
      () => active && setState({ signed, verified: { status: 'unavailable' } }),
    );
    return () => {
      active = false;
    };
  }, [signed, roomId, onlineTick, synced]);
  return state.signed === signed ? state.verified : { status: 'checking' };
}

/** The revealed hints that the API signed for this room. Others are dropped. */
export function useVerifiedHints(
  entries: unknown[],
  roomId: string,
  synced = true,
): HintAttestation[] {
  const onlineTick = useOnlineTick();
  const [hints, setHints] = useState<HintAttestation[]>([]);
  useEffect(() => {
    let active = true;
    Promise.all(
      entries.map((entry) =>
        verifySigned<HintAttestation>((entry as { signed?: unknown } | null)?.signed).catch(
          () => null,
        ),
      ),
    ).then((values) => {
      if (!active) return;
      const seen = new Set<string>();
      setHints(
        values.filter((h): h is HintAttestation => {
          if (h?.v !== 1 || h.type !== 'hint' || h.rid !== roomId) return false;
          const key = `${h.slug}:${h.index}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }),
      );
    });
    return () => {
      active = false;
    };
  }, [entries, roomId, onlineTick, synced]);
  return hints;
}
