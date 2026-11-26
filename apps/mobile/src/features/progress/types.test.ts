import type { Attempt } from '@justgo/contracts';
import { displayEntry } from './types';

it('shows a rep from its own words and venue, with no opener in the row', () => {
  const attempt: Attempt = {
    id: '00000000-0000-4000-8000-000000000001',
    challengeId: 'c1',
    venue: 'park',
    levelId: 'level-1',
    instruction: 'Asked for a coffee recommendation.',
    startedAt: '2026-11-11T23:05:00.000Z',
    startTimeZone: 'America/Toronto',
    displayTimeZone: 'America/Toronto',
    activityDate: '2026-11-11',
    reflection: null,
  };
  expect(displayEntry(attempt)).toEqual({
    attemptId: attempt.id,
    instruction: 'Asked for a coffee recommendation.',
    venue: 'park',
    startedAt: attempt.startedAt,
    timeZone: 'America/Toronto',
    reflectionStatus: 'none',
    feeling: null,
    reflectionText: null,
  });
});
