'use client';

import { useRef, useState } from 'react';
import { formatCount, formatDay, niceMax } from '@/lib/chart';

const WIDTH = 320;
const HEIGHT = 120;
const LEFT = 38;
const BOTTOM = 20;
const TOP = 8;
const GAP = 2;
const MAX_BAR = 24;

/**
 * One metric over the last 30 days as columns. Single series, so no legend:
 * the title says what is plotted. Hover a column, or Tab to the chart and use the
 * arrow keys, to read a day.
 */
export function DailyColumns({
  title,
  days,
  values,
  aggregate = 'sum',
}: {
  title: string;
  days: string[];
  values: number[];
  /** Peaks are summarised by their maximum; counts by their sum. */
  aggregate?: 'sum' | 'max';
}) {
  const [hover, setHover] = useState<number | null>(null);
  /** The column Tab goes to: the one read last, at first today. */
  const [current, setCurrent] = useState(values.length - 1);
  const columns = useRef<(SVGGElement | null)[]>([]);
  if (values.length === 0 || days.length === 0) {
    return (
      <figure className="flex flex-col gap-2 rounded-xl border border-board-edge bg-surface p-4">
        <figcaption className="font-semibold">{title}</figcaption>
        <p className="text-sm text-ink-soft">No data yet.</p>
      </figure>
    );
  }

  const max = niceMax(Math.max(...values, 0));
  const plotW = WIDTH - LEFT;
  const plotH = HEIGHT - TOP - BOTTOM;
  const band = plotW / values.length;
  const barW = Math.max(1, Math.min(MAX_BAR, band - GAP));
  const y = (v: number) => TOP + plotH - (v / max) * plotH;
  const total = values.reduce((a, b) => a + b, 0);
  const summary =
    aggregate === 'max'
      ? `Highest: ${formatCount(Math.max(...values, 0))}`
      : `${formatCount(total)} in 30 days`;

  function onKeyDown(event: React.KeyboardEvent, index: number) {
    const target = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      Home: 0,
      End: values.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    columns.current[target]?.focus();
  }

  const tooltipLeftPct =
    hover !== null ? Math.min(Math.max(((LEFT + (hover + 0.5) * band) / WIDTH) * 100, 18), 82) : 50;

  return (
    <figure className="flex flex-col gap-2 rounded-xl border border-board-edge bg-surface p-4">
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-ink-soft">{summary}</span>
      </figcaption>
      <div className="relative">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="w-full"
          role="group"
          aria-label={`${title} per day for the last 30 days. ${summary}.`}
          onMouseLeave={() => setHover(null)}
        >
          <line
            x1={LEFT}
            x2={WIDTH}
            y1={TOP}
            y2={TOP}
            stroke="var(--color-board-edge)"
            strokeWidth={1}
          />
          <line
            x1={LEFT}
            x2={WIDTH}
            y1={TOP + plotH}
            y2={TOP + plotH}
            stroke="var(--color-board-edge)"
            strokeWidth={1}
          />
          <text
            x={LEFT - 6}
            y={TOP + 4}
            textAnchor="end"
            className="fill-ink-faint text-[9px] tabular-nums"
          >
            {formatCount(max)}
          </text>
          <text
            x={LEFT - 6}
            y={TOP + plotH + 3}
            textAnchor="end"
            className="fill-ink-faint text-[9px]"
          >
            0
          </text>
          {values.map((v, i) => {
            const x = LEFT + i * band + (band - barW) / 2;
            const h = TOP + plotH - y(v);
            const r = Math.min(4, barW / 2, h);
            const day = days[i]!;
            return (
              <g
                key={day}
                ref={(el) => {
                  columns.current[i] = el;
                }}
                tabIndex={i === Math.min(current, values.length - 1) ? 0 : -1}
                role="img"
                aria-label={`${formatDay(day)}: ${formatCount(v)}`}
                onMouseEnter={() => setHover(i)}
                onFocus={() => {
                  setHover(i);
                  setCurrent(i);
                }}
                onKeyDown={(e) => onKeyDown(e, i)}
                onBlur={() => setHover((cur) => (cur === i ? null : cur))}
              >
                <rect x={LEFT + i * band} y={TOP} width={band} height={plotH} fill="transparent" />
                {v > 0 && (
                  <path
                    d={`M${x},${TOP + plotH} V${y(v) + r} Q${x},${y(v)} ${x + r},${y(v)} H${x + barW - r} Q${x + barW},${y(v)} ${x + barW},${y(v) + r} V${TOP + plotH} Z`}
                    fill="var(--color-marker-blue)"
                    opacity={hover === null || hover === i ? 1 : 0.45}
                  />
                )}
              </g>
            );
          })}
          <text x={LEFT} y={HEIGHT - 4} className="fill-ink-faint text-[9px]">
            {formatDay(days[0]!)}
          </text>
          <text x={WIDTH} y={HEIGHT - 4} textAnchor="end" className="fill-ink-faint text-[9px]">
            Today (UTC)
          </text>
        </svg>
        {hover !== null && days[hover] && (
          <div
            className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-md bg-ink px-2 py-1 text-xs whitespace-nowrap text-board shadow"
            style={{ left: `${tooltipLeftPct}%` }}
            aria-hidden="true"
          >
            {formatDay(days[hover]!)}: <strong>{formatCount(values[hover]!)}</strong>
          </div>
        )}
      </div>
    </figure>
  );
}
