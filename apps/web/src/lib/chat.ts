import type { ChatMessage } from '@pairprep/shared';

/** The messages to show. The chat is shared, so it can hold entries that are not messages. */
export function readChat(entries: readonly unknown[]): ChatMessage[] {
  return entries.filter((entry): entry is ChatMessage => {
    const m = entry as Partial<ChatMessage> | null;
    return !!m && typeof m === 'object' && typeof m.text === 'string' && typeof m.name === 'string';
  });
}
