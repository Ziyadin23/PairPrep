'use client';

import { useEffect, useState } from 'react';

type Author = 'ada' | 'sam';

const AUTHORS: Record<Author, { name: string; color: string }> = {
  ada: { name: 'Ada', color: '#2457d6' },
  sam: { name: 'Sam', color: '#d33a4a' },
};

/** The demo document: each line is typed by one of the two people, in order. */
const LINES: { author: Author; text: string }[] = [
  { author: 'ada', text: 'def balanced(text):' },
  { author: 'ada', text: '    pairs = {")": "(", "]": "[", "}": "{"}' },
  { author: 'sam', text: '    stack = []' },
  { author: 'ada', text: '    for ch in text:' },
  { author: 'sam', text: '        if ch in "([{":' },
  { author: 'sam', text: '            stack.append(ch)' },
  { author: 'ada', text: '        elif ch in pairs:' },
  { author: 'ada', text: '            if not stack or stack.pop() != pairs[ch]:' },
  { author: 'ada', text: '                return False' },
  { author: 'sam', text: '    return not stack' },
];

const TOTAL = LINES.reduce((n, l) => n + l.text.length, 0);
const TICK_MS = 38;

function useTypedCount(): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) {
      setCount(TOTAL);
      return;
    }
    let timer: number | undefined;
    const start = window.setTimeout(() => {
      timer = window.setInterval(() => {
        setCount((c) => {
          if (c >= TOTAL && timer !== undefined) window.clearInterval(timer);
          return Math.min(TOTAL, c + 1);
        });
      }, TICK_MS);
    }, 500);
    const onMotionChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        window.clearTimeout(start);
        if (timer !== undefined) window.clearInterval(timer);
        setCount(TOTAL);
      }
    };
    mq.addEventListener('change', onMotionChange);
    return () => {
      window.clearTimeout(start);
      if (timer !== undefined) window.clearInterval(timer);
      mq.removeEventListener('change', onMotionChange);
    };
  }, []);
  return count;
}

/**
 * A small, self-playing picture of the product: two people writing one
 * function, each with their own named cursor.
 */
export function CursorDemo() {
  const typed = useTypedCount();

  // Work out how much of each line is visible and where each cursor sits.
  let remaining = typed;
  const visible = LINES.map((line) => {
    const shown = Math.min(line.text.length, Math.max(0, remaining));
    remaining -= line.text.length;
    return shown;
  });
  const cursors: Partial<Record<Author, { line: number; col: number }>> = {};
  LINES.forEach((line, i) => {
    if (visible[i]! > 0 || i === 0) cursors[line.author] = { line: i, col: visible[i]! };
  });
  const lastLine = visible.findLastIndex((n) => n > 0);
  const done = typed >= TOTAL;

  return (
    <figure
      aria-label="Two people, Ada and Sam, writing a bracket-matching function together"
      className="overflow-hidden rounded-xl bg-panel text-[13px] leading-6 text-slate-200 shadow-[0_24px_48px_-24px_rgba(24,33,43,0.55)] ring-1 ring-panel-line sm:text-sm"
    >
      <div className="flex items-center justify-between border-b border-panel-line bg-panel-raised px-4 py-2.5 text-xs text-slate-400">
        <span className="font-mono">balanced.py</span>
        <span className="flex items-center gap-3">
          {(Object.keys(AUTHORS) as Author[]).map((a) => (
            <span key={a} className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: AUTHORS[a].color }} />
              {AUTHORS[a].name}
            </span>
          ))}
        </span>
      </div>
      <pre className="overflow-x-auto px-0 py-4 font-mono" aria-hidden="true">
        {LINES.map((line, i) => (
          <div key={i} className="flex min-h-6 whitespace-pre">
            <span className="w-10 shrink-0 pr-4 text-right text-slate-600 select-none">
              {i <= Math.max(lastLine, 0) ? i + 1 : ''}
            </span>
            <span className="relative">
              {line.text.slice(0, visible[i])}
              {(Object.keys(cursors) as Author[])
                .filter((a) => cursors[a]!.line === i)
                .map((a) => (
                  <Caret key={a} author={a} col={cursors[a]!.col} showName={!done} />
                ))}
            </span>
          </div>
        ))}
      </pre>
    </figure>
  );
}

function Caret({ author, col, showName }: { author: Author; col: number; showName: boolean }) {
  const { name, color } = AUTHORS[author];
  return (
    <span className="absolute top-0 h-6" style={{ left: `${col}ch` }}>
      <span className="absolute top-0.5 h-5 w-0.5" style={{ background: color }} />
      <span
        className={`absolute -top-4 left-0 rounded-sm px-1 font-sans text-[10px] leading-4 font-semibold whitespace-nowrap text-white transition-opacity delay-[1500ms] duration-500 ${showName ? 'opacity-100' : 'opacity-0'}`}
        style={{ background: color }}
      >
        {name}
      </span>
    </span>
  );
}
