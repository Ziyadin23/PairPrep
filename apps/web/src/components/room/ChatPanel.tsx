'use client';

import { type ChatMessage, LIMITS } from '@pairprep/shared';
import { useEffect, useRef, useState } from 'react';
import type * as Y from 'yjs';
import { randomId } from '@/lib/id';
import { useYArray } from '@/lib/yhooks';

/** Room chat, stored in the shared document (so it is part of the replay). */
export function ChatPanel({
  chat,
  me,
}: {
  chat: Y.Array<ChatMessage>;
  me: { name: string; color: string };
}) {
  const messages = useYArray(chat);
  const [draft, setDraft] = useState('');
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages.length]);

  function send(event: React.FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    chat.doc!.transact(() => {
      chat.push([{ id: randomId(), name: me.name, color: me.color, text, ts: Date.now() }]);
      if (chat.length > LIMITS.chatHistoryMax) chat.delete(0, chat.length - LIMITS.chatHistoryMax);
    });
    setDraft('');
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ol
        ref={list}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3 text-sm"
        aria-label="Chat messages"
        data-testid="chat-messages"
      >
        {messages.length === 0 && (
          <li className="text-ink-soft">Messages here are seen by everyone in the room.</li>
        )}
        {messages.map((m) => (
          <li key={m.id} className="flex flex-col gap-0.5">
            <span className="flex items-baseline gap-2 text-xs">
              <span className="font-semibold" style={{ color: m.color }}>
                {m.name}
              </span>
              <time className="text-ink-faint" dateTime={new Date(m.ts).toISOString()}>
                {new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </time>
            </span>
            <span className="break-words whitespace-pre-wrap">{m.text}</span>
          </li>
        ))}
      </ol>
      <form onSubmit={send} className="border-t border-board-edge p-2">
        <label htmlFor="chat-input" className="sr-only">
          Message
        </label>
        <input
          id="chat-input"
          className="h-9 w-full rounded-md border border-board-edge bg-white px-3 text-sm focus:border-marker-blue focus:outline-none"
          placeholder="Message the room, Enter to send"
          maxLength={LIMITS.chatMessageMax}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          data-testid="chat-input"
        />
      </form>
    </div>
  );
}
