'use client';

import { useEffect, useRef, useState } from 'react';
import { isLoopbackHost } from '@/lib/address';
import { Button } from '../ui';

function copyWithFallback(text: string): boolean {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function CopyLinkButton({ roomId }: { roomId: string }) {
  const [copied, setCopied] = useState(false);
  const [manualUrl, setManualUrl] = useState<string | null>(null);
  const [loopbackWarning, setLoopbackWarning] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    };
  }, []);

  async function copy() {
    const url = `${window.location.origin}/r/${roomId}`;
    const loopback = isLoopbackHost(window.location.hostname);
    if (loopback) setLoopbackWarning(true);

    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) ok = copyWithFallback(url);

    if (ok) {
      setManualUrl(null);
      setCopied(true);
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } else {
      setManualUrl(url);
    }
  }

  return (
    <div className="relative flex items-center">
      <Button variant="secondary" onClick={copy} className="h-9" data-testid="copy-invite-link">
        {copied ? 'Link copied' : 'Copy invite link'}
      </Button>
      <span className="sr-only" aria-live="polite">
        {copied ? 'Invite link copied to clipboard.' : ''}
      </span>

      {(loopbackWarning || manualUrl) && (
        <div
          role="status"
          data-testid="invite-link-note"
          className="absolute top-full right-0 z-30 mt-2 w-80 max-w-[90vw] rounded-lg border border-board-edge bg-surface p-3 text-xs leading-relaxed text-ink shadow-lg"
        >
          {manualUrl && (
            <div className="mb-2 flex flex-col gap-1">
              <label htmlFor="manual-invite-url" className="font-semibold">
                Copy this link manually:
              </label>
              <input
                id="manual-invite-url"
                readOnly
                value={manualUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full rounded border border-board-edge bg-board px-2 py-1 font-mono text-xs"
              />
            </div>
          )}
          {loopbackWarning && (
            <p className="text-ink-soft">
              <strong className="text-ink">This link only works on this computer.</strong> To invite
              someone else, open PairPrep at your network address (for example{' '}
              <code className="rounded bg-board px-1 font-mono">http://192.168.1.20:8080</code>) and
              copy the link there. Host status is saved per address.
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              setLoopbackWarning(false);
              setManualUrl(null);
            }}
            className="mt-2 font-semibold text-marker-blue hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
