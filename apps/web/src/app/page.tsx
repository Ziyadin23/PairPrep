import Link from 'next/link';
import { CreateRoomForm } from '@/components/landing/CreateRoomForm';
import { CursorDemo } from '@/components/landing/CursorDemo';
import { JoinByLink } from '@/components/landing/JoinByLink';
import { RecentRooms } from '@/components/landing/RecentRooms';
import { ThemeToggle } from '@/components/ThemeToggle';

const STEPS = [
  { title: 'Create a room', body: 'No account. Pick a name and you are the host.' },
  { title: 'Send the link', body: 'Anyone with it joins with just a display name.' },
  { title: 'Solve together', body: 'Pick a problem, start the timer, run the code against tests.' },
  { title: 'Watch the replay', body: 'Step back through every edit to see how the solution grew.' },
];

export default function HomePage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-5 sm:px-8">
      <header className="flex items-center justify-between py-6">
        <span className="text-lg font-bold tracking-tight">PairPrep</span>
        <nav className="flex items-center gap-4">
          <Link href="/stats" className="text-sm font-medium text-ink-soft hover:text-ink">
            Usage stats
          </Link>
          <ThemeToggle />
        </nav>
      </header>

      <main className="flex flex-1 flex-col">
        <section className="grid items-center gap-12 py-10 lg:grid-cols-[1fr_1.05fr] lg:py-16">
          <div className="flex min-w-0 max-w-xl flex-col gap-8">
            <div className="flex flex-col gap-5">
              <h1 className="text-[2.6rem] leading-[1.05] font-bold tracking-[-0.02em] text-balance sm:text-[3.4rem]">
                Practice coding interviews in one shared editor.
              </h1>
              <p className="max-w-[34rem] text-lg leading-relaxed text-ink-soft">
                Open a room, send the link, and work through a problem with a friend: live cursors,
                a shared timer, code that really runs, and a replay of how you got there.
              </p>
            </div>
            <CreateRoomForm />
            <RecentRooms />
            <div className="border-t border-board-edge pt-6">
              <JoinByLink />
            </div>
          </div>
          <CursorDemo />
        </section>

        <section aria-label="How it works" className="border-t border-board-edge py-12">
          <ol className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-4">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-ink/20 text-sm font-semibold text-ink-soft">
                  {i + 1}
                </span>
                <div className="flex flex-col gap-1">
                  <h2 className="font-semibold">{step.title}</h2>
                  <p className="text-[15px] leading-relaxed text-ink-soft">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t border-board-edge py-6 text-sm text-ink-faint">
        PairPrep keeps no accounts and runs no trackers. Usage stats are anonymous counts.
      </footer>
    </div>
  );
}
