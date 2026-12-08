'use client';

import type {
  Difficulty,
  HintAttestation,
  LanguageId,
  ProblemDetail,
  ProblemSummary,
} from '@pairprep/shared';
import { Markdown } from '@/components/Markdown';
import { Button } from '../ui';

const DIFFICULTY: Record<Difficulty, string> = {
  easy: 'text-marker-green',
  medium: 'text-amber-700',
  hard: 'text-marker-red',
};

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
}) {
  return (
    <aside
      className="flex h-full min-h-0 flex-col border-r border-board-edge bg-board"
      aria-label="Problem"
      data-testid="problem-panel"
    >
      <div className="border-b border-board-edge p-3">
        <label htmlFor="problem-select" className="sr-only">
          Problem
        </label>
        <select
          id="problem-select"
          className="h-9 w-full rounded-md border border-board-edge bg-white px-2 text-sm font-medium focus:border-marker-blue focus:outline-none"
          value={slug ?? ''}
          onChange={(e) => onSelect(e.target.value || null)}
          data-testid="problem-select"
        >
          <option value="">Free practice (no problem)</option>
          {(['easy', 'medium', 'hard'] as const).map((d) => (
            <optgroup key={d} label={d[0]!.toUpperCase() + d.slice(1)}>
              {problems
                .filter((p) => p.difficulty === d)
                .map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.title}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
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
          <p className="text-ink-soft">Loading problem…</p>
        ) : error || !problem ? (
          <p className="text-marker-red">{error ?? 'Could not load this problem.'}</p>
        ) : (
          <ProblemBody
            problem={problem}
            revealedHints={revealedHints.filter((h) => h.slug === problem.slug)}
            language={language}
            onUseStarter={onUseStarter}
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
}: {
  problem: ProblemDetail;
  revealedHints: HintAttestation[];
  language: LanguageId;
  onUseStarter: (code: string) => void;
}) {
  const starter = problem.starterCode[language];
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
          <div key={i} className="rounded-lg border border-board-edge bg-white p-3 text-sm">
            <p className="mb-1 text-ink-soft">Input</p>
            <pre className="overflow-x-auto font-mono text-[13px] whitespace-pre-wrap">
              {example.input}
            </pre>
            <p className="mt-2 mb-1 text-ink-soft">Output</p>
            <pre className="overflow-x-auto font-mono text-[13px]">{example.output}</pre>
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
            <li key={c}>{c}</li>
          ))}
        </ul>
      </section>

      {revealedHints.length > 0 && (
        <section className="flex flex-col gap-2" data-testid="revealed-hints">
          <h3 className="font-semibold">Hints from your interviewer</h3>
          {[...revealedHints]
            .sort((a, b) => a.index - b.index)
            .map((h) => (
              <p key={h.index} className="rounded-lg bg-amber-100/70 px-3 py-2 text-sm">
                {h.text}
              </p>
            ))}
        </section>
      )}
    </article>
  );
}
