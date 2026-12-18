'use client';

import Link from 'next/link';
import { Button } from '@/components/ui';

export default function RouteError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="max-w-md text-sm text-ink-soft">
        An unexpected error interrupted this page. Your code in active rooms is kept locally in the
        browser.
      </p>
      <div className="flex items-center gap-3">
        <Button onClick={reset}>Try again</Button>
        <Link href="/" className="text-sm font-semibold text-marker-blue hover:underline">
          Go home
        </Link>
      </div>
    </main>
  );
}
