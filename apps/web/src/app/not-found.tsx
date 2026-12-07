import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <Link href="/" className="font-semibold text-marker-blue hover:underline">
        Go to PairPrep
      </Link>
    </main>
  );
}
