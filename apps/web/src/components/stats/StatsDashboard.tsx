'use client';

import type { AnalyticsSummary } from '@pairprep/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { formatCount, formatDay } from '@/lib/chart';
import { ThemeToggle } from '../ThemeToggle';
import { Button } from '../ui';
import { DailyColumns } from './DailyColumns';

const METRICS = [
  { key: 'roomsCreated', title: 'Rooms created' },
  { key: 'sessions', title: 'Sessions' },
  { key: 'runs', title: 'Code runs' },
  { key: 'peakConcurrent', title: 'Peak concurrent users', aggregate: 'max' },
] as const;

export function StatsDashboard() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [error, setError] = useState('');
  const [showTable, setShowTable] = useState(false);

  const load = useCallback(() => {
    setError('');
    apiFetch<AnalyticsSummary>('/analytics/summary').then(setSummary, (e: Error) =>
      setError(e.message),
    );
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-5 sm:px-8">
      <header className="flex items-center justify-between py-6">
        <Link href="/" className="text-lg font-bold tracking-tight">
          PairPrep
        </Link>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={load}
            className="text-sm font-medium text-ink-soft hover:text-ink"
          >
            Refresh
          </button>
          <ThemeToggle />
        </div>
      </header>
      <main className="flex flex-col gap-8 pb-16">
        <div className="flex max-w-2xl flex-col gap-2">
          <h1 className="text-3xl font-bold tracking-tight">Usage stats</h1>
          <p className="text-ink-soft">
            Anonymous counts only. PairPrep stores no visitor identifiers and runs no tracking
            scripts; these numbers are daily totals kept on our own server.
          </p>
        </div>

        {error && (
          <div role="alert" className="flex items-center gap-3">
            <p className="text-marker-red">{error}</p>
            <Button variant="secondary" className="h-8 text-xs" onClick={load}>
              Retry
            </Button>
          </div>
        )}
        {!summary ? (
          !error && (
            <p className="text-ink-soft" role="status">
              Loading…
            </p>
          )
        ) : (
          <>
            <dl
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5"
              data-testid="stat-tiles"
            >
              <Tile label="Using PairPrep now" value={summary.activeUsers} />
              <Tile label="Rooms created" value={summary.totals.roomsCreated} />
              <Tile label="Sessions" value={summary.totals.sessions} />
              <Tile label="Code runs" value={summary.totals.runs} />
              <Tile label="Most people online at once" value={summary.totals.peakConcurrent} />
            </dl>

            <section className="flex flex-col gap-4" aria-labelledby="daily-heading">
              <div className="flex items-baseline justify-between">
                <h2 id="daily-heading" className="text-lg font-semibold">
                  Last 30 days
                </h2>
                <button
                  type="button"
                  className="text-sm font-medium text-marker-blue hover:underline"
                  onClick={() => setShowTable((v) => !v)}
                  aria-expanded={showTable}
                >
                  {showTable ? 'Show charts' : 'Show as table'}
                </button>
              </div>
              {showTable ? (
                <div className="overflow-x-auto rounded-xl border border-board-edge bg-surface">
                  <table className="w-full text-sm">
                    <caption className="sr-only">
                      Daily PairPrep usage counts for the last 30 days
                    </caption>
                    <thead className="text-left text-ink-soft">
                      <tr>
                        <th scope="col" className="px-3 py-2 font-medium">
                          Day
                        </th>
                        {METRICS.map((m) => (
                          <th key={m.key} scope="col" className="px-3 py-2 text-right font-medium">
                            {m.title}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      {[...summary.days].reverse().map((d) => (
                        <tr key={d.day} className="border-t border-board-edge">
                          <th scope="row" className="px-3 py-1.5 text-left font-normal">
                            {formatDay(d.day)}
                          </th>
                          {METRICS.map((m) => (
                            <td key={m.key} className="px-3 py-1.5 text-right">
                              {formatCount(d[m.key])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {METRICS.map((m) => (
                    <DailyColumns
                      key={m.key}
                      title={m.title}
                      days={summary.days.map((d) => d.day)}
                      values={summary.days.map((d) => d[m.key])}
                      aggregate={'aggregate' in m ? m.aggregate : 'sum'}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-board-edge bg-surface p-4">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="text-3xl font-semibold tracking-tight">{formatCount(value)}</dd>
    </div>
  );
}
