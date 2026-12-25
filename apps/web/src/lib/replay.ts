import type { ChatMessage, HistoryEntry } from '@pairprep/shared';
import * as Y from 'yjs';
import { readChat } from './chat';

/** Idle gaps longer than this are shortened, so a coffee break doesn't stall playback. */
export const MAX_GAP_MS = 2000;
const CHECKPOINT_EVERY = 250;

/** How long to wait before showing the next step, at the given speed. */
export function stepDelay(previousTs: number, nextTs: number, speed: number): number {
  return Math.min(Math.max(nextTs - previousTs, 0), MAX_GAP_MS) / speed;
}

export interface ReplayFrame {
  code: string;
  language: string | undefined;
  problemSlug: string | undefined;
  chat: ChatMessage[];
}

const asString = (value: unknown) => (typeof value === 'string' ? value : undefined);

function decode(base64: string): Uint8Array {
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

/**
 * The room's history as a sequence of steps. Step 0 is the empty document;
 * step i has the first i logged updates applied. Checkpoints make seeking
 * backwards cheap.
 */
export class ReplayTimeline {
  readonly length: number;
  readonly timestamps: number[];
  private readonly updates: Uint8Array[];
  private readonly checkpoints = new Map<number, Uint8Array>();
  private doc = new Y.Doc();
  private applied = 0;

  constructor(entries: HistoryEntry[]) {
    this.updates = entries.map((e) => decode(e.update));
    this.timestamps = entries.map((e) => e.ts);
    this.length = entries.length;
    const scratch = new Y.Doc();
    this.updates.forEach((u, i) => {
      Y.applyUpdate(scratch, u);
      if ((i + 1) % CHECKPOINT_EVERY === 0)
        this.checkpoints.set(i + 1, Y.encodeStateAsUpdate(scratch));
    });
    scratch.destroy();
  }

  /** Time of a step: the empty start shows the first update's time. */
  timeAt(step: number): number {
    return this.timestamps[Math.max(0, Math.min(step, this.length) - 1)] ?? 0;
  }

  frameAt(step: number): ReplayFrame {
    const target = Math.max(0, Math.min(step, this.length));
    if (target < this.applied) this.rebuild(target);
    for (; this.applied < target; this.applied++)
      Y.applyUpdate(this.doc, this.updates[this.applied]!);
    const meta = this.doc.getMap('meta');
    return {
      code: this.doc.getText('code').toString(),
      language: asString(meta.get('language')),
      problemSlug: asString(meta.get('problemSlug')),
      chat: readChat(this.doc.getArray('chat').toArray()),
    };
  }

  destroy(): void {
    this.doc.destroy();
  }

  private rebuild(target: number): void {
    this.doc.destroy();
    this.doc = new Y.Doc();
    this.applied = 0;
    const base = Math.floor(target / CHECKPOINT_EVERY) * CHECKPOINT_EVERY;
    const checkpoint = this.checkpoints.get(base);
    if (checkpoint) {
      Y.applyUpdate(this.doc, checkpoint);
      this.applied = base;
    }
  }
}

/** True between the two halves of a character such as an emoji. */
function splitsCharacter(text: string, index: number): boolean {
  return (
    /[\uD800-\uDBFF]/.test(text.charAt(index - 1)) && /[\uDC00-\uDFFF]/.test(text.charAt(index))
  );
}

/** The smallest single edit that turns `before` into `after` (common prefix and suffix kept). */
export function minimalEdit(
  before: string,
  after: string,
): { start: number; end: number; text: string } {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  if (splitsCharacter(before, start) || splitsCharacter(after, start)) start--;
  let endBefore = before.length;
  let endAfter = after.length;
  while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1]) {
    endBefore--;
    endAfter--;
  }
  if (splitsCharacter(before, endBefore) || splitsCharacter(after, endAfter)) {
    endBefore++;
    endAfter++;
  }
  return { start, end: endBefore, text: after.slice(start, endAfter) };
}
