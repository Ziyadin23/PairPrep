import type {
  CreateRoomResponse,
  JoinRoomResponse,
  RoomInfo,
  RunInput,
  RunResult,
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
    }),
  run: (roomId: string, token: string, body: RunInput) =>
    apiFetch<RunResult>(`/rooms/${roomId}/runs`, {
      method: 'POST',
      token,
      body: JSON.stringify(body),
    }),
};
