import type { Metadata } from 'next';
import { Red_Hat_Mono, Schibsted_Grotesk } from 'next/font/google';
import './globals.css';

const sans = Schibsted_Grotesk({ subsets: ['latin'], variable: '--font-schibsted' });
const mono = Red_Hat_Mono({ subsets: ['latin'], variable: '--font-red-hat-mono' });

export const metadata: Metadata = {
  title: 'PairPrep',
  description: 'Real-time pair-programming rooms for coding interview practice.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
