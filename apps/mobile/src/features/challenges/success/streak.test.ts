import { AccountRepository } from '../../../data/activity/repository';
import {
  MemoryStorage,
  card,
  input,
  owner,
  today,
  zone,
  uuid,
} from '../../../../test-support/journal';
import { streakOpenedBy } from './streak';

const repositories: AccountRepository[] = [];
async function setup() {
  const repo = new AccountRepository({
    accountId: owner,
    storage: new MemoryStorage(),
    today,
    timeZone: zone,
  });
  repositories.push(repo);
  repo.setEnvironment({ active: true, online: false });
  await repo.hydrate();
  return repo;
}
const on = (n: number, date: string) => ({
  ...input(n),
  startedAt: `${date}T14:00:00.000Z`,
});
afterEach(() => {
  repositories.forEach((r) => r.dispose());
  repositories.length = 0;
});

it('opens day 1 for the first completion of a day with no streak behind it', async () => {
  const repo = await setup();
  await repo.complete(on(1, '2026-10-02'), card);
  await repo.complete(input(2), card);
  expect(streakOpenedBy(repo.store.getState(), uuid(2))).toBe(1);
});

it('counts the days before today into the streak it opens', async () => {
  const repo = await setup();
  await repo.complete(on(1, '2026-10-03'), card);
  await repo.complete(on(2, '2026-10-04'), card);
  await repo.complete(input(3), card);
  expect(streakOpenedBy(repo.store.getState(), uuid(3))).toBe(3);
});

it('opens no streak for a later completion that day, another day or an unknown attempt', async () => {
  const repo = await setup();
  await repo.complete(on(1, '2026-10-04'), card);
  await repo.complete(input(2), card);
  await repo.complete(input(3), card);
  const state = repo.store.getState();
  expect(streakOpenedBy(state, uuid(2))).toBeNull();
  expect(streakOpenedBy(state, uuid(3))).toBeNull();
  expect(streakOpenedBy(state, uuid(1))).toBeNull();
  expect(streakOpenedBy(state, uuid(9))).toBeNull();
});
