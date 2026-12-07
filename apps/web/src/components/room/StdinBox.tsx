'use client';

import { LIMITS } from '@pairprep/shared';
import type * as Y from 'yjs';
import { useYMapValue } from '@/lib/yhooks';

/** Program input, shared with the room (the last edit wins). */
export function StdinBox({ meta }: { meta: Y.Map<unknown> }) {
  const value = useYMapValue<string>(meta, 'stdin') ?? '';
  return (
    <label className="flex h-full min-h-0 flex-col bg-panel-raised">
      <span className="px-3 pt-2 pb-1 text-xs font-medium text-slate-400">Input (stdin)</span>
      <textarea
        className="min-h-0 flex-1 resize-none bg-transparent px-3 pb-2 font-mono text-[13px] leading-5 text-slate-200 placeholder:text-slate-600 focus:outline-none"
        placeholder="Text your program reads from standard input"
        spellCheck={false}
        maxLength={LIMITS.stdinMaxBytes}
        value={value}
        onChange={(e) => meta.set('stdin', e.target.value)}
        data-testid="stdin"
      />
    </label>
  );
}
