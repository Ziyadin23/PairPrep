export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

/**
 * Saves text a short while after the last change, one request at a time. If
 * the text changes while a save is in flight, the newest text is saved once
 * that request finishes, so an older save can never land after a newer one.
 */
export class NotesSaver {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private inFlight = false;
  /** Text not yet sent to the server, or null when everything is sent. */
  private unsent: string | null = null;

  constructor(
    private readonly save: (content: string, options: { keepalive: boolean }) => Promise<unknown>,
    private readonly onState: (state: SaveState) => void,
    private readonly delayMs = 700,
  ) {}

  /** True while some text has not been stored yet. */
  get pending(): boolean {
    return this.unsent !== null || this.inFlight;
  }

  change(content: string): void {
    this.unsent = content;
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
    if (this.inFlight || this.unsent === null) return;
    const content = this.unsent;
    this.unsent = null;
    this.inFlight = true;
    this.save(content, { keepalive }).then(
      () => this.finish(true),
      () => this.finish(false),
    );
  }

  private finish(ok: boolean): void {
    this.inFlight = false;
    if (this.unsent !== null) {
      // Newer text arrived while this request was in flight.
      this.flush();
      return;
    }
    this.onState(ok ? 'saved' : 'error');
  }
}
