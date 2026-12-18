'use client';

import type {
  Difficulty,
  HintAttestation,
  LanguageId,
  ProblemDetail,
  ProblemSummary,
} from '@pairprep/shared';
import { useMemo, useState } from 'react';
import { Markdown } from '@/components/Markdown';
import { Button } from '../ui';

const DIFFICULTY: Record<Difficulty, string> = {
  easy: 'text-marker-green',
  medium: 'text-amber-700 dark:text-amber-300',
  hard: 'text-marker-red',
};

const SUPERSCRIPTS: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '-': '⁻',
};

function formatConstraint(text: string): string {
  return text.replace(/10\^(-?\d+)/g, (_, exp: string) => {
    const sup = [...exp].map((ch) => SUPERSCRIPTS[ch] ?? ch).join('');
    return `10${sup}`;
  });
}

export function ProblemPanel({
  problems,
  slug,
  onSelect,
  problem,
  loading,
  error,
  revealedHints,
  language,
  onUseStarter,
  onLoadStdin,
  onClose,
}: {
  problems: ProblemSummary[];
  slug: string | undefined;
  onSelect: (slug: string | null) => void;
  problem: ProblemDetail | undefined;
  loading: boolean;
  error: string | undefined;
  /** Revealed hints whose signature checked out. */
  revealedHints: HintAttestation[];
  language: LanguageId;
  onUseStarter: (code: string) => void;
  onLoadStdin?: (input: string) => void;
  onClose?: () => void;
}) {
  const [query, setQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState('');

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const p of problems) for (const t of p.tags) set.add(t);
    return [...set].sort();
  }, [problems]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return problems.filter((p) => {
      if (selectedTag && !p.tags.includes(selectedTag)) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.difficulty.includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [problems, query, selectedTag]);

  // Keep the currently active room problem selectable even if filtered out.
  const visibleProblems = useMemo(() => {
    if (!slug || filtered.some((p) => p.slug === slug)) return filtered;
    const current = problems.find((p) => p.slug === slug);
    return current ? [current, ...filtered] : filtered;
  }, [filtered, problems, slug]);

  const pickRandom = () => {
    const pool = filtered.filter((p) => p.slug !== slug);
    const list = pool.length > 0 ? pool : filtered;
    if (list.length === 0) return;
    const picked = list[Math.floor(Math.random() * list.length)]!;
    onSelect(picked.slug);
  };

  return (
    <aside
      className="flex h-full min-h-0 flex-col border-r border-board-edge bg-board"
      aria-label="Problem"
      data-testid="problem-panel"
    >
      <div className="flex flex-col gap-2 border-b border-board-edge p-3">
        <div className="flex items-center gap-1.5">
          <label htmlFor="problem-select" className="sr-only">
            Problem
          </label>
          <select
            id="problem-select"
            className="h-9 min-w-0 flex-1 rounded-md border border-board-edge bg-surface px-2 text-sm font-medium text-ink focus:border-marker-blue"
            value={slug ?? ''}
            onChange={(e) => onSelect(e.target.value || null)}
            data-testid="problem-select"
          >
            <option value="">Free practice (no problem)</option>
            {(['easy', 'medium', 'hard'] as const).map((d) => {
              const items = visibleProblems.filter((p) => p.difficulty === d);
              if (items.length === 0) return null;
              return (
                <optgroup key={d} label={d[0]!.toUpperCase() + d.slice(1)}>
                  {items.map((p) => (
                    <option key={p.slug} value={p.slug}>
                      {p.title}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>
          {problems.length > 0 && (
            <button
              type="button"
              onClick={pickRandom}
              className="h-9 shrink-0 rounded-md border border-board-edge bg-surface px-2.5 text-xs font-medium text-ink-soft hover:border-ink-faint hover:text-ink"
              title="Pick a random problem"
            >
              Random
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex size-9 shrink-0 items-center justify-center rounded-md border border-board-edge bg-surface text-base text-ink-soft hover:text-ink lg:hidden"
              aria-label="Close problem panel"
              data-testid="close-problem-panel"
            >
              ×
            </button>
          )}
        </div>

        {problems.length > 0 && (
          <div className="flex items-center gap-1.5">
            <label htmlFor="problem-filter" className="sr-only">
              Filter problems
            </label>
            <input
              id="problem-filter"
              type="search"
              placeholder="Filter problems…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-7 min-w-0 flex-1 rounded border border-board-edge bg-surface px-2 text-xs text-ink placeholder:text-ink-faint focus:border-marker-blue"
            />
            <label htmlFor="problem-tag-filter" className="sr-only">
              Filter by topic
            </label>
            <select
              id="problem-tag-filter"
              value={selectedTag}
              onChange={(e) => setSelectedTag(e.target.value)}
              className="h-7 max-w-[11ch] rounded border border-board-edge bg-surface px-1.5 text-xs text-ink-soft focus:border-marker-blue"
            >
              <option value="">All topics</option>
              {allTags.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 text-[15px] leading-relaxed">
        {!slug ? (
          <div className="flex flex-col gap-2 text-ink-soft">
            <p>Pick a problem to work on together, or use the editor freely.</p>
            <p className="text-sm">
              Each problem has examples you can see and hidden tests that check your solution.
            </p>
          </div>
        ) : loading ? (
          <p className="text-ink-soft" role="status">
            Loading problem…
          </p>
        ) : error || !problem ? (
          <p className="text-marker-red" role="alert">
            {error ?? 'Could not load this problem.'}
          </p>
        ) : (
          <ProblemBody
            problem={problem}
            revealedHints={revealedHints.filter((h) => h.slug === problem.slug)}
            language={language}
            onUseStarter={onUseStarter}
            onLoadStdin={onLoadStdin}
          />
        )}
      </div>
    </aside>
  );
}

function ProblemBody({
  problem,
  revealedHints,
  language,
  onUseStarter,
  onLoadStdin,
}: {
  problem: ProblemDetail;
  revealedHints: HintAttestation[];
  language: LanguageId;
  onUseStarter: (code: string) => void;
  onLoadStdin?: (input: string) => void;
}) {
  const starter = problem.starterCode[language];
  const [loadedExample, setLoadedExample] = useState<number | null>(null);

  return (
    <article className="flex flex-col gap-5">
      <header className="flex flex-col gap-1.5">
        <h2 className="text-xl leading-tight font-bold" data-testid="problem-title">
          {problem.title}
        </h2>
        <p className="text-sm text-ink-soft">
          <span className={`font-semibold capitalize ${DIFFICULTY[problem.difficulty]}`}>
            {problem.difficulty}
          </span>
          <span className="text-ink-faint"> / </span>
          {problem.tags.join(', ')}
        </p>
      </header>

      <Markdown text={problem.statement} />

      {starter && (
        <div>
          <Button
            variant="secondary"
            className="h-9"
            onClick={() => onUseStarter(starter)}
            data-testid="use-starter"
          >
            Use starter code
          </Button>
        </div>
      )}

      <section className="flex flex-col gap-3">
        <h3 className="font-semibold">Examples</h3>
        {problem.examples.map((example, i) => (
          <div key={i} className="rounded-lg border border-board-edge bg-surface p-3 text-sm">
            <div className="mb-1 flex items-center justify-between gap-2">
              <p className="text-ink-soft">Input</p>
              {onLoadStdin && (
                <button
                  type="button"
                  onClick={() => {
                    onLoadStdin(example.input);
                    setLoadedExample(i);
                    window.setTimeout(
                      () => setLoadedExample((cur) => (cur === i ? null : cur)),
                      1500,
                    );
                  }}
                  className="text-xs font-medium text-marker-blue hover:underline"
                  data-testid={`load-stdin-${i}`}
                >
                  {loadedExample === i ? 'Loaded into stdin' : 'Load into stdin'}
                </button>
              )}
            </div>
            <pre className="overflow-x-auto font-mono text-[13px] whitespace-pre-wrap">
              {example.input}
            </pre>
            <p className="mt-2 mb-1 text-ink-soft">Output</p>
            <pre className="overflow-x-auto font-mono text-[13px] whitespace-pre-wrap">
              {example.output}
            </pre>
            {example.explanation && (
              <Markdown text={example.explanation} className="mt-2 text-ink-soft" />
            )}
          </div>
        ))}
        <p className="text-sm text-ink-soft">
          Plus {problem.hiddenTestCount} hidden tests when you press Run tests.
        </p>
      </section>

      <section className="flex flex-col gap-2 text-sm">
        <h3 className="text-[15px] font-semibold">Input and output</h3>
        <Markdown text={problem.inputFormat} />
        <Markdown text={`Output: ${problem.outputFormat}`} />
      </section>

      <section className="flex flex-col gap-2 text-sm">
        <h3 className="text-[15px] font-semibold">Constraints</h3>
        <ul className="list-disc space-y-1 pl-5">
          {problem.constraints.map((c) => (
            <li key={c}>{formatConstraint(c)}</li>
          ))}
        </ul>
      </section>

      {revealedHints.length > 0 && (
        <section className="flex flex-col gap-2" data-testid="revealed-hints">
          <h3 className="font-semibold">Hints from your interviewer</h3>
          {[...revealedHints]
            .sort((a, b) => a.index - b.index)
            .map((h) => (
              <div
                key={h.index}
                className="rounded-lg bg-amber-100/70 px-3 py-2 text-sm dark:bg-amber-900/30"
              >
                <Markdown text={h.text} />
              </div>
            ))}
        </section>
      )}
    </article>
  );
}
