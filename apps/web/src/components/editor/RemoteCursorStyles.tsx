'use client';

import { contrastOnColor } from '@pairprep/shared';
import type { Peer } from '@/lib/yhooks';

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Escapes text for use inside a double-quoted CSS string. */
function cssString(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (ch === '"' || ch === '\\') out += `\\${ch}`;
    else if (code < 0x20 || code === 0x7f || ch === '<' || ch === '>')
      out += `\\${code.toString(16)} `;
    else out += ch;
  }
  return `"${out}"`;
}

/**
 * y-monaco marks remote selections with `yRemoteSelection-<clientId>` and the
 * cursor with `yRemoteSelectionHead-<clientId>`. This injects each peer's colour
 * and name for those classes.
 */
export function RemoteCursorStyles({ peers }: { peers: Peer[] }) {
  const rules = peers
    .filter((p) => !p.isMe)
    .map(({ clientId, user }) => {
      const color = HEX.test(user.color) ? user.color : '#596573';
      const fg = contrastOnColor(color);
      return `
.yRemoteSelection-${clientId} { background-color: ${color}40; }
.yRemoteSelectionHead-${clientId} { border-color: ${color}; }
.yRemoteSelectionHead-${clientId}::after { content: ${cssString(user.name)}; background: ${color}; color: ${fg}; }`;
    })
    .join('\n');
  return <style>{rules}</style>;
}
