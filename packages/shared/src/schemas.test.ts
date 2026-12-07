import { describe, expect, it } from 'vitest';
import { createRoomSchema, joinRoomSchema, runSchema } from './schemas';
import { LIMITS } from './limits';

describe('schemas', () => {
  it('trims and limits display names', () => {
    expect(joinRoomSchema.parse({ displayName: '  Ada  ' }).displayName).toBe('Ada');
    expect(joinRoomSchema.safeParse({ displayName: '   ' }).success).toBe(false);
    expect(joinRoomSchema.safeParse({ displayName: 'x'.repeat(33) }).success).toBe(false);
  });

  it('allows a room without a name', () => {
    expect(createRoomSchema.parse({})).toEqual({});
  });

  it('rejects unknown languages and oversized code', () => {
    expect(runSchema.safeParse({ language: 'cobol', code: '' }).success).toBe(false);
    expect(
      runSchema.safeParse({ language: 'python', code: 'x'.repeat(LIMITS.codeMaxBytes + 1) })
        .success,
    ).toBe(false);
    expect(runSchema.safeParse({ language: 'python', code: 'print(1)' }).success).toBe(true);
  });
});
