import { AccountRepository } from '../../../data/activity/repository';
import {
  MemoryStorage,
  card,
  input,
  owner,
  today,
  zone,
} from '../../../../test-support/journal';
import { streakForecast, streakLine } from './streak';

const repositories: AccountRepository[] = [];
async function history(...dates: string[]) {
  const repo = new AccountRepository({
    accountId: owner,
    storage: new MemoryStorage(),
    today,
    timeZone: zone,
  });
  repositories.push(repo);
  repo.setEnvironment({ active: true, online: false });
  await repo.hydrate();
  for (const [n, date] of dates.entries())
    await repo.complete(
      { ...input(n + 1), startedAt: `${date}T14:00:00.000Z` },
      card,
    );
  return repo.store.getState();
}
afterEach(() => {
  repositories.forEach((r) => r.dispose());
  repositories.length = 0;
});

it('counts today in the streak before today has a completion', async () => {
  const state = await history('2026-10-03', '2026-10-04');
  expect(streakForecast(state)).toEqual({ days: 3, grows: true });
  expect(streakLine(streakForecast(state)!)).toBe(
    'Finish it to make your streak 3 days.',
  );
});

it('starts a one-day streak after a missed day or with no history', async () => {
  const empty = await history();
  expect(streakLine(streakForecast(empty)!)).toBe(
    'Finish it to make your streak 1 day.',
  );
  const broken = await history('2026-10-02');
  expect(streakForecast(broken)).toEqual({ days: 1, grows: true });
});

it('keeps the count once today already has a completion', async () => {
  const state = await history('2026-10-04', today);
  expect(streakForecast(state)).toEqual({ days: 2, grows: false });
  expect(streakLine(streakForecast(state)!)).toBe('Your streak is 2 days.');
});

it('shows nothing until the history is ready', () => {
  expect(streakForecast(null)).toBeNull();
});
