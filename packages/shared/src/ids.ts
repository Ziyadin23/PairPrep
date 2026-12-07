/** Room IDs are 16 random bytes encoded as base64url: 22 characters, 128 bits. */
export const ROOM_ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export function isRoomId(value: string): boolean {
  return ROOM_ID_PATTERN.test(value);
}

/**
 * Accepts a full room link, a path such as `/r/<id>`, or a bare ID, and returns
 * the room ID, or null if none is found.
 */
export function parseRoomInput(input: string): string | null {
  const trimmed = input.trim();
  if (isRoomId(trimmed)) return trimmed;
  const match = /\/r\/([A-Za-z0-9_-]{22})(?:[/?#]|$)/.exec(trimmed);
  return match?.[1] ?? null;
}
