import type {
  CreateRoomResponse,
  CustomTestsInput,
  JoinRoomResponse,
  ProblemDetail,
  ProblemSummary,
  RoomInfo,
  RunInput,
  SignedRunResult,
  SignedSubmissionResult,
  SubmissionInput,
} from '@pairprep/shared';
import { API_URL } from './config';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit & { token?: string } = {},
): Promise<T> {
  const { token, headers, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...rest,
      headers: {
        ...(rest.body ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    });
  } catch {
    throw new ApiError(
      0,
      'Could not reach the PairPrep server. Check your connection and try again.',
    );
  }
  const body = (await res.json().catch(() => null)) as
    (T & { message?: string | string[]; retryAfterSeconds?: number }) | null;
  if (!res.ok) {
    const message = Array.isArray(body?.message) ? body.message.join('; ') : body?.message;
    throw new ApiError(
      res.status,
      message ?? `Request failed (${res.status})`,
      body?.retryAfterSeconds,
    );
  }
  return body as T;
}

export const api = {
  createRoom: (name?: string) =>
    apiFetch<CreateRoomResponse>('/rooms', { method: 'POST', body: JSON.stringify({ name }) }),
  getRoom: (id: string) => apiFetch<RoomInfo>(`/rooms/${id}`),
  joinRoom: (id: string, displayName: string, hostKey?: string) =>
    apiFetch<JoinRoomResponse>(`/rooms/${id}/join`, {
      method: 'POST',
      body: JSON.stringify({ displayName, hostKey }),
      // Rejoining waits for this answer, so it must not hang.
      signal: AbortSignal.timeout(15_000),
    }),
  run: (roomId: string, token: string, body: RunInput) =>
    apiFetch<SignedRunResult>(`/rooms/${roomId}/runs`, {
      method: 'POST',
      token,
      body: JSON.stringify(body),
    }),
  submit: (roomId: string, token: string, body: SubmissionInput) =>
    apiFetch<SignedSubmissionResult>(`/rooms/${roomId}/submissions`, {
      method: 'POST',
      token,
      body: JSON.stringify(body),
    }),
  customTests: (roomId: string, token: string, body: CustomTestsInput) =>
    apiFetch<SignedSubmissionResult>(`/rooms/${roomId}/custom-tests`, {
      method: 'POST',
      token,
      body: JSON.stringify(body),
    }),
  getSigningKey: () => apiFetch<{ alg: 'Ed25519'; publicKey: string }>('/signing-key'),
  listProblems: () => apiFetch<ProblemSummary[]>('/problems'),
  /** With a host token the response includes hints. */
  getProblem: (slug: string, token?: string) =>
    apiFetch<ProblemDetail>(`/problems/${slug}`, { token }),
  getNotes: (roomId: string, token: string) =>
    apiFetch<{ content: string; updatedAt: string | null }>(`/rooms/${roomId}/notes`, { token }),
  /** `keepalive` lets the request finish while the page is closing. */
  saveNotes: (roomId: string, token: string, content: string, options?: { keepalive?: boolean }) =>
    apiFetch<{ content: string; updatedAt: string }>(`/rooms/${roomId}/notes`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ content }),
      keepalive: options?.keepalive,
    }),
};
