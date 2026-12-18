import type { Metadata } from 'next';
import { Red_Hat_Mono, Schibsted_Grotesk } from 'next/font/google';
import './globals.css';

const sans = Schibsted_Grotesk({ subsets: ['latin'], variable: '--font-schibsted' });
const mono = Red_Hat_Mono({ subsets: ['latin'], variable: '--font-red-hat-mono' });

export const metadata: Metadata = {
  title: 'PairPrep',
  description: 'Real-time pair-programming rooms for coding interview practice.',
  openGraph: {
    title: 'PairPrep',
    description: 'Real-time pair-programming rooms for coding interview practice.',
    type: 'website',
  },
};

/** Applies the saved light/dark/system preference before first paint to prevent theme flicker. */
const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('pairprep:theme');var d=t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
