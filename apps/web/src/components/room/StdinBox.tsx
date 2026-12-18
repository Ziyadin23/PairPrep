'use client';

import { LIMITS, truncateUtf8 } from '@pairprep/shared';
import { useState } from 'react';
import type * as Y from 'yjs';
import { useYMapValue } from '@/lib/yhooks';

/** Program input, shared with the room (the last edit wins). */
export function StdinBox({ meta }: { meta: Y.Map<unknown> }) {
  const value = useYMapValue<string>(meta, 'stdin') ?? '';
  const [clipped, setClipped] = useState(false);

  function onChange(next: string) {
    // The server limits input in UTF-8 bytes, not characters.
    const limited = truncateUtf8(next, LIMITS.stdinMaxBytes);
    setClipped(limited.truncated);
    meta.set('stdin', limited.text);
  }

  return (
    <label className="flex h-full min-h-0 flex-col bg-panel-raised">
      <span className="px-3 pt-2 pb-1 text-xs font-medium text-slate-300">Input (stdin)</span>
      <textarea
        className="min-h-0 flex-1 resize-none bg-transparent px-3 pb-2 font-mono text-[13px] leading-5 text-slate-100 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-marker-blue"
        placeholder="Text your program reads from standard input"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid="stdin"
      />
      {clipped && (
        <span className="px-3 pb-2 text-xs text-amber-300" role="status" data-testid="stdin-limit">
          Input is limited to {LIMITS.stdinMaxBytes / 1024} KB. The rest was cut off.
        </span>
      )}
    </label>
  );
}
