import { z } from 'zod';
import { timeZoneSchema, venueSchema } from './challenges.ts';
import { feelingSchema, reflectionSchema } from './reflections.ts';
export const activityDateSchema = z.iso
  .date()
  .refine((date) => !date.startsWith('0000-'));
/** Restored completions have always accepted instructions up to this length. */
export const ATTEMPT_INSTRUCTION_MAX_LENGTH = 10000;
const challengeIdSchema = z.string().min(1).max(80);
const instructionSchema = z.string().min(1).max(ATTEMPT_INSTRUCTION_MAX_LENGTH);
const loggedInstruction = (instruction: string | undefined) =>
  instruction !== undefined && instruction.trim() !== '';
export const LOGGED_APPROACH_NEEDS_INSTRUCTION =
  'A logged approach needs its opening words';
/**
 * An attempt with no `challengeId` is a logged approach. Its instruction is the
 * person's own answer to "How did you open?", so it cannot be blank.
 */
export const opensWithChallengeOrWords = (attempt: {
  challengeId?: string | undefined;
  instruction: string;
}) =>
  attempt.challengeId !== undefined || loggedInstruction(attempt.instruction);
const attemptFields = z
  .object({
    id: z.uuid(),
    challengeId: challengeIdSchema.optional(),
    venue: venueSchema,
    levelId: z.literal('level-1'),
    instruction: instructionSchema,
    startedAt: z.iso.datetime(),
    startTimeZone: timeZoneSchema.nullable(),
    displayTimeZone: timeZoneSchema,
    activityDate: activityDateSchema,
    reflection: reflectionSchema.nullable(),
  })
  .strict();
export const attemptSchema = attemptFields.refine(
  opensWithChallengeOrWords,
  LOGGED_APPROACH_NEEDS_INSTRUCTION,
);
export type Attempt = z.infer<typeof attemptSchema>;
// Private journal fields belong only to the device/local display model.
export const completionAttemptSchema = attemptFields
  .omit({ reflection: true })
  .refine(opensWithChallengeOrWords, LOGGED_APPROACH_NEEDS_INSTRUCTION);
export type CompletionAttempt = z.infer<typeof completionAttemptSchema>;
export const completionAttemptResultSchema = z
  .object({ attempt: completionAttemptSchema })
  .strict();
/** A start names a catalog opener, or a logged approach carries its own words. */
export const createAttemptSchema = z
  .object({
    id: z.uuid(),
    challengeId: challengeIdSchema.optional(),
    instruction: instructionSchema.optional(),
    venue: venueSchema,
    startedAt: z.iso.datetime().refine((date) => !date.startsWith('0000-')),
    startTimeZone: timeZoneSchema,
    expectedEpoch: z.number().int().nonnegative().optional(),
  })
  .strict()
  .refine(
    (input) =>
      input.challengeId === undefined
        ? loggedInstruction(input.instruction)
        : input.instruction === undefined,
    'Name an opener or give the opening words, not both',
  );
export type CreateAttempt = z.infer<typeof createAttemptSchema>;
export const attemptResultSchema = z
  .object({ attempt: attemptSchema })
  .strict();
export const patchAttemptSchema = z
  .object({
    submissionId: z.uuid(),
    expectedReflectionRevision: z.number().int().nonnegative(),
    reflection: z
      .object({
        feeling: feelingSchema.nullable().optional(),
        text: z.string().max(10000).nullable().optional(),
      })
      .strict()
      .refine(
        (value) => value.feeling !== undefined || value.text !== undefined,
      ),
  })
  .strict();
export type PatchAttempt = z.infer<typeof patchAttemptSchema>;
export const patchAttemptResponseSchema = z
  .object({
    attempt: attemptSchema,
    acknowledgement: z
      .object({
        submissionId: z.uuid(),
        appliedRevision: z.number().int().positive(),
      })
      .strict(),
  })
  .strict();
export type PatchAttemptResponse = z.infer<typeof patchAttemptResponseSchema>;
export const reflectionConflictSchema = z
  .object({
    code: z.literal('REFLECTION_CONFLICT'),
    requestId: z.string(),
    currentAttempt: attemptSchema,
  })
  .strict();
