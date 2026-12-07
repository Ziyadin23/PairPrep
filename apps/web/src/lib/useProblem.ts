'use client';

import type { ProblemDetail, ProblemSummary } from '@pairprep/shared';
import { useEffect, useState } from 'react';
import { api } from './api';

export function useProblemList(): ProblemSummary[] {
  const [problems, setProblems] = useState<ProblemSummary[]>([]);
  useEffect(() => {
    api.listProblems().then(setProblems, () => setProblems([]));
  }, []);
  return problems;
}

/** Loads the selected problem. Hosts get hints, because their token says so. */
export function useProblem(slug: string | undefined, token: string) {
  const [state, setState] = useState<{ slug?: string; detail?: ProblemDetail; error?: string }>({});
  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    api.getProblem(slug, token).then(
      (detail) => !cancelled && setState({ slug, detail }),
      (err: Error) => !cancelled && setState({ slug, error: err.message }),
    );
    return () => {
      cancelled = true;
    };
  }, [slug, token]);
  if (!slug || state.slug !== slug) return { loading: !!slug };
  return { loading: false, detail: state.detail, error: state.error };
}
