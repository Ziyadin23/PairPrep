import type { LanguageId } from './languages';

export type Role = 'host' | 'guest';

export interface RoomInfo {
  id: string;
  name: string;
  createdAt: string;
}

export interface CreateRoomResponse {
  room: RoomInfo;
  /** Secret proving the creator is the host. Returned only once. */
  hostKey: string;
}

export interface Participant {
  id: string;
  name: string;
  color: string;
  role: Role;
}

export interface JoinRoomResponse {
  token: string;
  participant: Participant;
  expiresAt: string;
}

/** Claims carried by a participant token. */
export interface TokenClaims {
  rid: string;
  pid: string;
  name: string;
  color: string;
  role: Role;
  /** Expiry, in seconds since the epoch. */
  exp: number;
}

export type RunStatus =
  | 'OK'
  | 'WRONG_ANSWER'
  | 'RUNTIME_ERROR'
  | 'COMPILE_ERROR'
  | 'TIMEOUT'
  | 'OUTPUT_LIMIT'
  | 'MEMORY_LIMIT'
  | 'REJECTED'
  | 'INTERNAL_ERROR';

export interface RunResult {
  status: RunStatus;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  signal: string | null;
  durationMs: number;
  /** True if stdout or stderr was cut to the output cap. */
  truncated: boolean;
}

export interface TestCaseResult {
  index: number;
  /** Example cases show their input and expected output; hidden cases do not. */
  hidden: boolean;
  passed: boolean;
  status: RunStatus;
  durationMs: number;
  input?: string;
  expected?: string;
  actual?: string;
  stderr?: string;
}

export interface SubmissionResult {
  problemSlug: string;
  passed: number;
  total: number;
  cases: TestCaseResult[];
}

/**
 * A JSON payload signed by the API (Ed25519, key from `GET /signing-key`).
 * Anyone can write to the shared document, so data that must come from the
 * server (run results, revealed hints) travels signed, and browsers show it
 * only after checking the signature. `payload` is the exact signed JSON text.
 */
export interface SignedPayload {
  payload: string;
  signature: string;
}

/** Signed by the API for each run or test submission. `by` comes from the caller's token. */
export type ResultAttestation =
  | {
      v: 1;
      type: 'run';
      rid: string;
      by: string;
      at: number;
      language: LanguageId;
      /** Optional SHA-256 hex digest of the code that produced this result. */
      codeSha256?: string;
      /** Optional SHA-256 hex digest of stdin that produced this result. */
      stdinSha256?: string;
      result: RunResult;
    }
  | {
      v: 1;
      type: 'test';
      rid: string;
      by: string;
      at: number;
      language: LanguageId;
      /** Optional SHA-256 hex digest of the code that produced this result. */
      codeSha256?: string;
      result: SubmissionResult;
    }
  | {
      v: 1;
      type: 'custom-test';
      rid: string;
      by: string;
      at: number;
      language: LanguageId;
      /** Optional SHA-256 hex digest of the code that produced this result. */
      codeSha256?: string;
      result: SubmissionResult;
    };

/** Signed by the API for each hint it gives a room's host, so the host can reveal it. */
export interface HintAttestation {
  v: 1;
  type: 'hint';
  rid: string;
  slug: string;
  index: number;
  text: string;
}

/** API responses for runs and submissions: the result plus its signed copy for the room. */
export type SignedRunResult = RunResult & { signed: SignedPayload };
export type SignedSubmissionResult = SubmissionResult & { signed: SignedPayload };

/**
 * What the shared output panel shows; stored in the Yjs `output` map. Results
 * are shown from the signed payload only; `error` is a message from the
 * browser that made the request (shown as plain text).
 */
export type SharedOutput =
  | { kind: 'result'; signed: SignedPayload }
  | { kind: 'error'; by: string; at: number; message: string };

/** A hint the host revealed, stored in the Yjs `hints` array. */
export interface RevealedHint {
  signed: SignedPayload;
}

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface ProblemSummary {
  slug: string;
  title: string;
  difficulty: Difficulty;
  tags: string[];
}

export interface ProblemExample {
  input: string;
  output: string;
  explanation?: string;
}

export interface ProblemDetail extends ProblemSummary {
  /** Markdown statement. */
  statement: string;
  inputFormat: string;
  outputFormat: string;
  examples: ProblemExample[];
  constraints: string[];
  starterCode: Partial<Record<LanguageId, string>>;
  hiddenTestCount: number;
  /** Present only for the room host. */
  hints?: string[];
  /** Present only for the room host: each hint signed for the host's room, ready to reveal. */
  signedHints?: SignedPayload[];
}

export interface ChatMessage {
  id: string;
  name: string;
  color: string;
  text: string;
  ts: number;
}

export interface TimerState {
  durationMs: number;
  /** Epoch ms when the timer was last started; null while paused or stopped. */
  startedAt: number | null;
  /** Time left at the last pause. */
  remainingMs: number;
}

export interface HistoryEntry {
  id: string;
  ts: number;
  /** Base64-encoded Yjs update. */
  update: string;
}

export interface HistoryPage {
  entries: HistoryEntry[];
  /** Pass as `after` to get the next page; null when there are no more. */
  next: string | null;
}

export interface DailyMetricPoint {
  day: string;
  roomsCreated: number;
  sessions: number;
  runs: number;
  peakConcurrent: number;
}

export interface AnalyticsSummary {
  totals: { roomsCreated: number; sessions: number; runs: number; peakConcurrent: number };
  activeUsers: number;
  days: DailyMetricPoint[];
}
