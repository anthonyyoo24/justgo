import { AccountRepository } from '../../data/activity/repository';
import {
  progressDay,
  progressMetrics,
} from '../../data/activity/progress/progress';
import {
  approachAttempt,
  approachWordsMaxLength,
  checkApproach,
  saveApproach,
} from './log-approach';
import {
  MemoryStorage,
  owner,
  today,
  uuid,
  zone,
} from '../../../test-support/journal';

const clock = {
  id: () => uuid(7),
  now: () => Date.parse(`${today}T14:00:00.000Z`),
  timeZone: () => zone,
};

it('names each missing answer and logs only a place with words', () => {
  expect(checkApproach({ venue: null, words: '' })).toEqual({
    ok: false,
    missing: { venue: true, words: true },
  });
  expect(checkApproach({ venue: 'cafe', words: '   \n ' })).toEqual({
    ok: false,
    missing: { venue: false, words: true },
  });
  expect(checkApproach({ venue: null, words: 'Said hi' })).toEqual({
    ok: false,
    missing: { venue: true, words: false },
  });
  expect(checkApproach({ venue: 'park', words: '  Said hi \n' })).toEqual({
    ok: true,
    venue: 'park',
    words: 'Said hi',
  });
});

it('keeps at most 200 characters of the words', () => {
  expect(approachWordsMaxLength).toBe(200);
  const long = 'a'.repeat(250);
  const check = checkApproach({ venue: 'gym', words: long });
  expect(check.ok && check.words).toBe('a'.repeat(200));
});

it('records no opener, the words, the place, now and the zone', () => {
  expect(approachAttempt({ venue: 'cafe', words: 'Said hi' }, clock)).toEqual({
    id: uuid(7),
    venue: 'cafe',
    instruction: 'Said hi',
    startedAt: `${today}T14:00:00.000Z`,
    startTimeZone: zone,
  });
});

describe('saveApproach', () => {
  let repository: AccountRepository;
  beforeEach(() => {
    repository = new AccountRepository({
      accountId: owner,
      storage: new MemoryStorage(),
      today,
      timeZone: zone,
    });
    repository.setEnvironment({ active: true, online: false });
  });
  afterEach(() => repository.dispose());

  it('saves a completion that opens day 1 of the streak and marks the flow', async () => {
    const input = approachAttempt({ venue: 'cafe', words: 'Said hi' }, clock);
    const saved = await saveApproach(repository, input);
    expect(saved).toMatchObject({
      id: uuid(7),
      venue: 'cafe',
      instruction: 'Said hi',
      activityDate: today,
      reflection: null,
    });
    expect(saved).not.toHaveProperty('challengeId');
    const state = repository.store.getState();
    expect(state.flowAttemptId).toBe(uuid(7));
    expect(progressDay(state, today).totalReps).toBe(1);
    expect(progressMetrics(state)).toMatchObject({
      totalReps: 1,
      currentStreak: 1,
    });
  });

  it('converges on one approach when the same Log it is retried', async () => {
    const input = approachAttempt({ venue: 'park', words: 'Asked' }, clock);
    await saveApproach(repository, input);
    await saveApproach(repository, input);
    expect(Object.keys(repository.store.getState().journal.records)).toEqual([
      uuid(7),
    ]);
  });
});
