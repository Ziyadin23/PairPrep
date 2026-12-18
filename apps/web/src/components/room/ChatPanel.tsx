'use client';

import { type ChatMessage, LIMITS, participantTextColor } from '@pairprep/shared';
import { useEffect, useRef, useState } from 'react';
import type * as Y from 'yjs';
import { randomId } from '@/lib/id';
import { serverNow } from '@/lib/serverClock';
import { useYArray } from '@/lib/yhooks';

function formatMessageTime(ts: unknown): { iso?: string; label: string } {
  if (typeof ts !== 'number' || !Number.isFinite(ts)) return { label: '' };
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return { label: '' };
  return {
    iso: date.toISOString(),
    label: date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
}

/** Room chat, stored in the shared document (so it is part of the replay). */
export function ChatPanel({
  chat,
  me,
}: {
  chat: Y.Array<ChatMessage>;
  me: { name: string; color: string };
}) {
  const rawMessages = useYArray(chat);
  const messages = rawMessages.filter(
    (m): m is ChatMessage =>
      !!m && typeof m === 'object' && typeof m.text === 'string' && typeof m.name === 'string',
  );
  const [draft, setDraft] = useState('');
  const list = useRef<HTMLOListElement>(null);
  const stickToBottom = useRef(true);
  const lastId = messages.at(-1)?.id;

  useEffect(() => {
    const el = list.current;
    if (!el || !stickToBottom.current) return;
    el.scrollTo({ top: el.scrollHeight });
  }, [lastId, messages.length]);

  function onScroll() {
    const el = list.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
  }

  function submitMessage() {
    const text = draft.trim();
    if (!text || !chat.doc) return;
    stickToBottom.current = true;
    chat.doc.transact(() => {
      chat.push([{ id: randomId(), name: me.name, color: me.color, text, ts: serverNow() }]);
      if (chat.length > LIMITS.chatHistoryMax) chat.delete(0, chat.length - LIMITS.chatHistoryMax);
    });
    setDraft('');
  }

  function send(event: React.FormEvent) {
    event.preventDefault();
    submitMessage();
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submitMessage();
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ol
        ref={list}
        onScroll={onScroll}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3 text-sm"
        aria-label="Chat messages"
        data-testid="chat-messages"
      >
        {messages.length === 0 && (
          <li className="text-ink-soft">Messages here are seen by everyone in the room.</li>
        )}
        {messages.map((m, idx) => {
          const time = formatMessageTime(m.ts);
          return (
            <li
              key={typeof m.id === 'string' ? m.id : `msg-${idx}`}
              className="flex flex-col gap-0.5"
            >
              <span className="flex items-baseline gap-2 text-xs">
                <span
                  className="font-semibold dark:brightness-150"
                  style={{
                    color: participantTextColor(typeof m.color === 'string' ? m.color : ''),
                  }}
                >
                  {m.name}
                </span>
                {time.label && (
                  <time className="text-ink-faint" dateTime={time.iso}>
                    {time.label}
                  </time>
                )}
              </span>
              <span className="break-words whitespace-pre-wrap">{m.text}</span>
            </li>
          );
        })}
      </ol>
      <form onSubmit={send} className="flex items-end gap-1.5 border-t border-board-edge p-2">
        <label htmlFor="chat-input" className="sr-only">
          Message
        </label>
        <textarea
          id="chat-input"
          rows={1}
          className="max-h-28 min-h-9 flex-1 resize-none rounded-md border border-board-edge bg-surface px-2.5 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-marker-blue"
          placeholder="Message the room (Enter to send, Shift+Enter for newline)"
          maxLength={LIMITS.chatMessageMax}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          data-testid="chat-input"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="h-9 shrink-0 rounded-md bg-marker-blue px-3 text-xs font-semibold text-white hover:bg-marker-blue-dark disabled:opacity-45"
        >
          Send
        </button>
      </form>
    </div>
  );
}
