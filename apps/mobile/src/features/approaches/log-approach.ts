import { randomUUID } from 'expo-crypto';
import type { Attempt, CreateAttempt, Venue } from '@justgo/contracts';
import type { AccountRepository } from '../../data/activity/repository';

/** Room for a sentence or two, well under the 10,000 the attempt allows. */
export const approachWordsMaxLength = 200;

/** What the sheet holds before Log it: a place, maybe, and the typed words. */
export type ApproachDraft = { venue: Venue | null; words: string };

/** Which required answers a draft still lacks, or the approach it logs. */
export type ApproachCheck =
  | { ok: true; venue: Venue; words: string }
  | { ok: false; missing: { venue: boolean; words: boolean } };

export function checkApproach({ venue, words }: ApproachDraft): ApproachCheck {
  const trimmed = words.trim().slice(0, approachWordsMaxLength);
  if (venue && trimmed) return { ok: true, venue, words: trimmed };
  return { ok: false, missing: { venue: !venue, words: !trimmed } };
}

/** The attempt one Log it records: no opener, the person's words, now, here. */
export function approachAttempt(
  { venue, words }: { venue: Venue; words: string },
  clock: {
    id?: () => string;
    now?: () => number;
    timeZone?: () => string;
  } = {},
): CreateAttempt {
  return {
    id: (clock.id ?? randomUUID)(),
    venue,
    instruction: words,
    startedAt: new Date((clock.now ?? Date.now)()).toISOString(),
    startTimeZone: (
      clock.timeZone ?? (() => Intl.DateTimeFormat().resolvedOptions().timeZone)
    )(),
  };
}

/**
 * Saves a logged approach the way an accepted opener saves, so it counts for
 * the streak, syncs, exports and backs up. The flow mark lets Reflection
 * clear it when the person finishes. Retrying the same input converges on
 * one saved approach.
 */
export async function saveApproach(
  repository: Pick<AccountRepository, 'setFlowAttempt' | 'complete'>,
  input: CreateAttempt,
): Promise<Attempt> {
  await repository.setFlowAttempt(input.id);
  return repository.complete(input);
}
