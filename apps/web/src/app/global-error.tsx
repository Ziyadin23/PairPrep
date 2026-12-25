'use client';

// This page replaces the root layout, styles included.
import './globals.css';

export default function GlobalError() {
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-board px-6 text-center text-ink">
        <h1 className="text-2xl font-bold">PairPrep hit an unexpected error</h1>
        <p className="max-w-md text-sm text-ink-soft">
          Reload the page to continue. Active room edits remain saved in your browser.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-md bg-marker-blue px-4 py-2 text-sm font-semibold text-white"
        >
          Reload
        </button>
      </body>
    </html>
  );
}
