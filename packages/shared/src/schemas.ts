import { z } from 'zod';
import { LANGUAGE_IDS } from './languages';
import { LIMITS } from './limits';
import { ROOM_ID_PATTERN } from './ids';
import { utf8Length as byteLength } from './output';

export const roomIdSchema = z.string().regex(ROOM_ID_PATTERN, 'Invalid room id');

export const createRoomSchema = z.object({
  name: z.string().trim().max(LIMITS.roomNameMax).optional(),
});
export type CreateRoomInput = z.infer<typeof createRoomSchema>;

export const joinRoomSchema = z.object({
  displayName: z.string().trim().min(1, 'Display name is required').max(LIMITS.displayNameMax),
  hostKey: z.string().max(64).optional(),
});
export type JoinRoomInput = z.infer<typeof joinRoomSchema>;

const codeSchema = z
  .string()
  .refine(
    (s) => byteLength(s) <= LIMITS.codeMaxBytes,
    `Code must be at most ${LIMITS.codeMaxBytes} bytes`,
  );

export const runSchema = z.object({
  language: z.enum(LANGUAGE_IDS),
  code: codeSchema,
  stdin: z
    .string()
    .refine((s) => byteLength(s) <= LIMITS.stdinMaxBytes, 'Input is too large')
    .optional(),
});
export type RunInput = z.infer<typeof runSchema>;

export const submissionSchema = z.object({
  language: z.enum(LANGUAGE_IDS),
  code: codeSchema,
  problemSlug: z.string().regex(/^[a-z0-9-]{1,64}$/),
});
export type SubmissionInput = z.infer<typeof submissionSchema>;

export const customTestCaseSchema = z.object({
  input: z.string().refine((s) => byteLength(s) <= LIMITS.stdinMaxBytes, 'Input is too large'),
  expected: z
    .string()
    .refine((s) => byteLength(s) <= LIMITS.outputMaxBytes, 'Expected output is too large')
    .optional(),
});
export type CustomTestCaseInput = z.infer<typeof customTestCaseSchema>;

export const customTestsSchema = z.object({
  language: z.enum(LANGUAGE_IDS),
  code: codeSchema,
  cases: z.array(customTestCaseSchema).min(1).max(10),
});
export type CustomTestsInput = z.infer<typeof customTestsSchema>;

export const notesSchema = z.object({
  content: z.string().refine((s) => byteLength(s) <= LIMITS.notesMaxBytes, 'Notes are too long'),
});
export type NotesInput = z.infer<typeof notesSchema>;

/** Largest value of a PostgreSQL `bigint`, the type of update log ids. */
const BIGINT_MAX = 9_223_372_036_854_775_807n;

export const historyQuerySchema = z.object({
  after: z
    .string()
    .regex(/^\d{1,19}$/)
    // zod runs this even when the regex fails, so only parse digit strings.
    .refine((s) => !/^\d+$/.test(s) || BigInt(s) <= BIGINT_MAX, 'Cursor is out of range')
    .optional(),
  limit: z.coerce.number().int().min(1).max(5000).default(1000),
});
