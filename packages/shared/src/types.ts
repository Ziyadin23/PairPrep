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

/** What the shared output panel shows; stored in the Yjs `output` map. */
export type SharedOutput =
  | { kind: 'run'; by: string; at: number; language: LanguageId; result: RunResult }
  | { kind: 'test'; by: string; at: number; language: LanguageId; result: SubmissionResult }
  | { kind: 'error'; by: string; at: number; message: string };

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
