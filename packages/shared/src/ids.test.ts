import { describe, expect, it } from 'vitest';
import { isRoomId, parseRoomInput } from './ids';
import { randomId } from './server';

describe('room ids', () => {
  it('generates 22-character base64url ids with 128 bits of randomness', () => {
    const id = randomId();
    expect(isRoomId(id)).toBe(true);
    expect(Buffer.from(id, 'base64url')).toHaveLength(16);
  });

  it('does not repeat', () => {
    const ids = new Set(Array.from({ length: 10_000 }, randomId));
    expect(ids.size).toBe(10_000);
  });

  it('parses bare ids, paths and full links', () => {
    const id = 'AbCdEfGhIjKlMnOpQrSt_-';
    expect(parseRoomInput(id)).toBe(id);
    expect(parseRoomInput(` /r/${id} `)).toBe(id);
    expect(parseRoomInput(`https://pairprep.example/r/${id}`)).toBe(id);
    expect(parseRoomInput(`https://pairprep.example/r/${id}/replay`)).toBe(id);
    expect(parseRoomInput(`https://pairprep.example/r/${id}?x=1`)).toBe(id);
  });

  it('rejects anything else', () => {
    expect(parseRoomInput('')).toBeNull();
    expect(parseRoomInput('hello')).toBeNull();
    expect(parseRoomInput('https://pairprep.example/r/short')).toBeNull();
    expect(parseRoomInput('https://pairprep.example/r/AbCdEfGhIjKlMnOpQrSt_-extra')).toBeNull();
  });
});
