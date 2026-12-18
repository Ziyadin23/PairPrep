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
  compileMemoryBytes: 512 * 1024 * 1024,
  outputMaxBytes: 64 * 1024,
  maxProcesses: 64,
} as const;

/** Participant tokens are valid for 12 hours; the client re-joins after that. */
export const TOKEN_TTL_SECONDS = 12 * 60 * 60;

/** Redis hash key where each realtime instance records `{ count, ts }`. */
export const REALTIME_INSTANCES_HASH_KEY = 'pairprep:rt:instances';

/** Stale threshold after which an instance's entry in the presence hash is ignored. */
export const REALTIME_INSTANCE_TTL_MS = 30_000;
