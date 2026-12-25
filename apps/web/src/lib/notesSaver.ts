export type SaveState = 'idle' | 'saving' | 'saved' | 'retrying' | 'error';

const RETRY_DELAYS_MS = [1_000, 2_000, 5_000, 10_000, 30_000];

function isNonRetryableClientError(err: unknown): boolean {
  const status = (err as { status?: unknown } | null)?.status;
  return typeof status === 'number' && status >= 400 && status < 500 && status !== 429;
}

/**
 * Saves text a short while after the last change, one request at a time. If
 * the text changes while a save is in flight, the newest text is saved once
 * that request finishes, so an older save can never land after a newer one.
 * Transient failures are retried automatically with backoff.
 */
export class NotesSaver {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private inFlight = false;
  private stopped = false;
  private failures = 0;
  /** Text not yet stored on the server, or null when everything is stored. */
  private unsent: string | null = null;
  /** Text of the request in flight. */
  private sending: string | null = null;

  constructor(
    private readonly save: (content: string, options: { keepalive: boolean }) => Promise<unknown>,
    private readonly onState: (state: SaveState) => void,
    private readonly delayMs = 700,
    private readonly onError?: (err: unknown) => void,
  ) {}

  /** True while some text has not been stored yet. */
  get pending(): boolean {
    return this.unsent !== null || this.inFlight;
  }

  /** The newest text the server has not confirmed, or null. Still valid after `stop`. */
  get unsaved(): string | null {
    return this.unsent ?? this.sending;
  }

  change(content: string): void {
    if (this.stopped) return;
    this.unsent = content;
    this.failures = 0;
    clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
    this.onState('saving');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), this.delayMs);
  }

  /**
   * Sends unsent text now. `keepalive` lets the request finish while the page
   * is being closed.
   */
  flush(keepalive = false): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
    if (this.inFlight || this.unsent === null) return;
    const content = this.unsent;
    this.unsent = null;
    this.sending = content;
    this.inFlight = true;
    this.save(content, { keepalive }).then(
      () => this.finish(true, content),
      (err: unknown) => this.finish(false, content, err),
    );
  }

  /** Stops all future retries after attempting one final keepalive flush. */
  stop(): void {
    this.stopped = true;
    this.flush(true);
    clearTimeout(this.timer);
    this.timer = undefined;
    clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
  }

  private finish(ok: boolean, sent: string, err?: unknown): void {
    this.inFlight = false;
    this.sending = null;
    if (ok) {
      this.failures = 0;
      if (this.unsent !== null) {
        // Newer text arrived while this request was in flight.
        this.flush();
        return;
      }
      this.onState('saved');
      return;
    }

    this.onError?.(err);
    if (this.stopped) {
      this.unsent ??= sent;
      return;
    }

    if (this.unsent !== null) {
      // Newer text arrived while this request failed: try saving the newest text now.
      this.failures = 0;
      this.flush();
      return;
    }

    if (isNonRetryableClientError(err)) {
      // Keep the failed content so a manual retry or reload handler can still see it,
      // but don't auto-retry permanent 4xx errors (other than 429).
      this.unsent = sent;
      this.onState('error');
      return;
    }

    this.unsent = sent;
    const delay = RETRY_DELAYS_MS[Math.min(this.failures, RETRY_DELAYS_MS.length - 1)]!;
    this.failures++;
    this.onState('retrying');
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      this.flush();
    }, delay);
  }
}
