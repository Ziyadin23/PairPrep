'use client';

import { useState } from 'react';
import { Button } from '../ui';

export function CopyLinkButton({ roomId }: { roomId: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    const url = `${window.location.origin}/r/${roomId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this link:', url);
    }
  }

  return (
    <Button variant="secondary" onClick={copy} className="h-9" aria-live="polite">
      {copied ? 'Link copied' : 'Copy invite link'}
    </Button>
  );
}
