import { describe, expect, it } from 'vitest';
import { historyQuerySchema } from './schemas';

describe('historyQuerySchema', () => {
  it('accepts cursors up to the Postgres bigint maximum', () => {
    expect(historyQuerySchema.safeParse({ after: '9223372036854775807' }).success).toBe(true);
    expect(historyQuerySchema.safeParse({ after: '0' }).success).toBe(true);
  });

  it('rejects non-numeric cursors without throwing', () => {
    expect(historyQuerySchema.safeParse({ after: 'abc' }).success).toBe(false);
    expect(historyQuerySchema.safeParse({ after: '12a' }).success).toBe(false);
  });

  it('rejects cursors above the bigint maximum', () => {
    expect(historyQuerySchema.safeParse({ after: '9223372036854775808' }).success).toBe(false);
    expect(historyQuerySchema.safeParse({ after: '9999999999999999999' }).success).toBe(false);
  });
});
