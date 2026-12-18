import { Fragment, type ReactNode } from 'react';

/**
 * Renders the small Markdown subset used in problem statements: paragraphs,
 * "- " lists, `inline code` and **bold**. No HTML is ever interpreted.
 */
export function Markdown({ text, className = '' }: { text: string; className?: string }) {
  const blocks = text.trim().split(/\n{2,}/);
  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      {blocks.map((block, i) => {
        const lines = block.split('\n');
        if (lines.every((l) => l.startsWith('- '))) {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {lines.map((l, j) => (
                <li key={j}>{inline(l.slice(2))}</li>
              ))}
            </ul>
          );
        }
        return <p key={i}>{inline(block.replace(/\n/g, ' '))}</p>;
      })}
    </div>
  );
}

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let i = 0;
  let key = 0;
  while (i < text.length) {
    const codeStart = text.indexOf('`', i);
    const boldStart = text.indexOf('**', i);
    const next =
      codeStart === -1 ? boldStart : boldStart === -1 ? codeStart : Math.min(codeStart, boldStart);
    if (next === -1) {
      out.push(<Fragment key={key++}>{text.slice(i)}</Fragment>);
      break;
    }
    if (next > i) out.push(<Fragment key={key++}>{text.slice(i, next)}</Fragment>);
    if (next === codeStart) {
      const end = text.indexOf('`', next + 1);
      if (end === -1) {
        out.push(<Fragment key={key++}>{text.slice(next)}</Fragment>);
        break;
      }
      out.push(
        <code key={key++} className="rounded bg-ink/[0.08] px-1 py-px font-mono text-[0.9em]">
          {text.slice(next + 1, end)}
        </code>,
      );
      i = end + 1;
    } else {
      const end = text.indexOf('**', next + 2);
      if (end === -1) {
        out.push(<Fragment key={key++}>{text.slice(next)}</Fragment>);
        break;
      }
      out.push(<strong key={key++}>{inline(text.slice(next + 2, end))}</strong>);
      i = end + 2;
    }
  }
  return out;
}
