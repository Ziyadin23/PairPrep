/** Limits shared by the client (for validation and UI) and the server (for enforcement). */
export const LIMITS = {
  roomNameMax: 80,
  displayNameMax: 32,
  codeMaxBytes: 64 * 1024,
  stdinMaxBytes: 16 * 1024,
  chatMessageMax: 500,
  chatHistoryMax: 500,
  notesMaxBytes: 32 * 1024,
  runTimeoutMs: 5_000,
  compileTimeoutMs: 10_000,
  runMemoryBytes: 256 * 1024 * 1024,
  outputMaxBytes: 64 * 1024,
  maxProcesses: 64,
} as const;

/** Participant tokens are valid for 12 hours; the client re-joins after that. */
export const TOKEN_TTL_SECONDS = 12 * 60 * 60;

/** Redis key prefix under which each realtime instance reports its connection count. */
export const REALTIME_CONNECTIONS_KEY_PREFIX = 'pairprep:rt:connections:';
