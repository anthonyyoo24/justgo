import { venues, type Catalog } from '@justgo/contracts';
import { ChallengeController, type ChallengeStart } from './controller';
import type { BundledCatalog } from './catalog/bundled';
import { AccountRepository } from '../../data/activity/repository';
import {
  MemoryStorage,
  deferred,
  owner,
  otherOwner,
  today,
  uuid,
  zone,
} from '../../../test-support/journal';

import { catalog } from '../../../test-support/challenge-catalog';
const day = 24 * 60 * 60 * 1000;
const retired = {
  ...catalog.cards[0]!,
  id: 'streets-retired',
  challengeId: 'retired-opener',
  text: 'Retired wording',
};
const bundled: BundledCatalog = {
  cards: catalog.cards.map((card) => ({ ...card, text: 'Shipped wording' })),
  retired: [retired],
};
let now: number;
const clock = {
  now: () => now,
  setTimeout: (callback: () => void, delay: number) =>
    setTimeout(callback, delay),
  clearTimeout: (timer: ReturnType<typeof setTimeout>) => clearTimeout(timer),
};
let storage: MemoryStorage;
let repository: AccountRepository;
let current: AccountRepository | null;
let controller: ChallengeController;
let request: jest.Mock;
let ids: jest.Mock;
let start: ChallengeStart;
beforeEach(async () => {
  now = Date.parse(`${today}T12:00:00.000Z`);
  storage = new MemoryStorage();
  repository = new AccountRepository({
    accountId: owner,
    storage,
    today,
    timeZone: zone,
    clock,
  });
  repository.setEnvironment({ active: true, online: false });
  await repository.hydrate();
  current = repository;
  request = jest.fn().mockResolvedValue(catalog);
  let n = 1;
  ids = jest.fn(() => uuid(n++));
  controller = new ChallengeController(
    { request },
    {
      repository: () => current,
      id: ids,
      random: () => 0.99,
      bundled,
    },
  );
  controller.changeAccount(owner);
  start = {
    card: catalog.cards[0]!,
    startedAt: `${today}T23:59:00.000Z`,
    startTimeZone: zone,
    turn: 0,
  };
});
afterEach(() => {
  controller.dispose();
  repository.dispose();
  current?.dispose();
});
async function downloaded() {
  await repository.cacheCatalog(catalog);
}

it('hydrates all venue decks and cycles without attempt IDs, product writes or unfinished state', async () => {
  await downloaded();
  await controller.refresh();
  for (const { id } of venues)
    expect(controller.getSnapshot().queues[id]?.cards).toHaveLength(2);
  controller.select('gym');
  controller.skip();
  expect(controller.getSnapshot().queues.gym?.cards[0]?.id).toBe('gym-1');
  expect(controller.getSnapshot()).not.toHaveProperty('active');
  expect(ids).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
  expect(repository.store.getState().journal.operations).toEqual([]);
});
it('only Completed creates an ID, saves offline, and ignores duplicate completion after success', async () => {
  await downloaded();

  await controller.complete(start);
  expect(ids).toHaveBeenCalledTimes(1);
  expect(controller.getSnapshot().success?.id).toBe(uuid(1));
  expect(
    repository.store.getState().journal.records[uuid(1)]?.phoneVersion,
  ).toBe(1);
  await controller.complete(start);
  await controller.dismissSuccess();
  expect(ids).toHaveBeenCalledTimes(1);
  expect(controller.getSnapshot()).not.toHaveProperty('active');
});
it('coalesces duplicate completion during a slow phone write', async () => {
  await downloaded();

  const block = deferred<void>();
  storage.blocked = block;
  const first = controller.complete(start);
  const duplicate = controller.complete(start);
  expect(first).toBe(duplicate);
  expect(controller.getSnapshot().saving).toBe(true);
  block.resolve();
  await first;
  expect(ids).toHaveBeenCalledTimes(1);
  expect(Object.keys(repository.store.getState().journal.records)).toHaveLength(
    1,
  );
});
it('retains the completion identity through an interrupted save and refuses give-up after submission', async () => {
  await downloaded();

  jest
    .spyOn(repository, 'complete')
    .mockRejectedValueOnce(new Error('interrupted'));
  await controller.complete(start);
  expect(controller.getSnapshot()).toMatchObject({
    saving: false,
    completionStarted: true,
    success: null,
  });
  expect(controller.getSnapshot().error).toContain('Try Completed again');
  controller.skip(start.card.venue);
  expect(controller.getSnapshot().queues.streets?.turn).toBe(0);
  await controller.complete(start);
  expect(controller.getSnapshot().success?.id).toBe(uuid(1));
  expect(ids).toHaveBeenCalledTimes(1);
  expect(repository.store.getState().journal.operations).toHaveLength(1);
});
it('keeps the completion retryable when the phone save fails', async () => {
  await downloaded();

  storage.fail = true;
  await controller.complete(start);
  expect(controller.getSnapshot()).toMatchObject({
    success: null,
    saving: false,
    error: 'This challenge could not be recorded. Try Completed again.',
  });
  storage.fail = false;
  await controller.complete(start);
  expect(controller.getSnapshot().success?.id).toBe(uuid(1));
  expect(ids).toHaveBeenCalledTimes(1);
});
const texts = () =>
  new Set(
    venues.flatMap(
      ({ id }) =>
        controller.getSnapshot().queues[id]?.cards.map((card) => card.text) ??
        [],
    ),
  );
it('opens the bundled catalog on first launch with no network and never shows loading or an error', async () => {
  await controller.refresh();
  for (const { id } of venues)
    expect(controller.getSnapshot().queues[id]?.cards).toHaveLength(2);
  expect(texts()).toEqual(new Set(['Shipped wording']));
  expect(request).not.toHaveBeenCalled();
  repository.setEnvironment({ online: true, active: true });
  request.mockRejectedValueOnce(new Error('outage'));
  await controller.refresh();
  request.mockResolvedValueOnce({ cards: [] });
  await controller.refresh();
  expect(request).toHaveBeenCalledTimes(2);
  expect(texts()).toEqual(new Set(['Shipped wording']));
  expect(controller.getSnapshot()).toMatchObject({ loading: false, error: '' });
});
it('refreshes a saved copy at most once a day and saves each download', async () => {
  repository.setEnvironment({ online: true, active: true });
  await controller.refresh();
  expect(request).toHaveBeenCalledTimes(1);
  expect(texts()).toEqual(new Set(['Say hello.']));
  expect(
    JSON.parse(storage.values.get(`justgo:v1:${owner}:catalog`)!),
  ).toMatchObject({ savedAt: now });
  now += day - 1;
  await controller.refresh();
  expect(request).toHaveBeenCalledTimes(1);
  now += 1;
  request.mockResolvedValueOnce({
    cards: catalog.cards.map((card) => ({ ...card, text: 'Next wording' })),
  });
  await controller.refresh();
  expect(request).toHaveBeenCalledTimes(2);
  expect(texts()).toEqual(new Set(['Next wording']));
  now += day / 2;
  await controller.refresh();
  expect(request).toHaveBeenCalledTimes(2);
});
it('keeps the saved copy and its deck when a due refresh fails', async () => {
  await downloaded();
  repository.setEnvironment({ online: true, active: true });
  controller.skip();
  now += day;
  const read = deferred<Catalog>();
  request.mockReturnValueOnce(read.promise);
  const first = controller.refresh();
  expect(controller.refresh()).toBe(first);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(request).toHaveBeenCalledTimes(1);
  expect(controller.getSnapshot()).toMatchObject({ loading: false, error: '' });
  read.reject(new Error('outage'));
  await first;
  expect(controller.getSnapshot()).toMatchObject({ error: '', loading: false });
  expect(controller.getSnapshot().queues.streets?.turn).toBe(1);
  expect(texts()).toEqual(new Set(['Say hello.']));
  expect(repository.store.getState().catalog).toEqual(catalog);
  request.mockResolvedValueOnce({
    cards: catalog.cards.filter((c) => c.venue === 'cafe'),
  });
  await controller.refresh();
  expect(controller.getSnapshot().queues.gym?.cards).toHaveLength(2);
  expect(repository.store.getState().catalog).toEqual(catalog);
});
it('gives a new account on the same phone the catalog at once', async () => {
  await downloaded();
  const next = new AccountRepository({
    accountId: otherOwner,
    storage,
    today,
    timeZone: zone,
    clock,
  });
  next.setEnvironment({ active: true, online: false });
  current = next;
  controller.changeAccount(otherOwner);
  await next.deckPreferences.settled();
  await Promise.resolve();
  for (const { id } of venues)
    expect(controller.getSnapshot().queues[id]?.cards).toHaveLength(2);
  expect(texts()).toEqual(new Set(['Shipped wording']));
  expect(controller.getSnapshot()).toMatchObject({ loading: false, error: '' });
  expect(request).not.toHaveBeenCalled();
  next.dispose();
});
it('hides retired openers from every deck but still resolves them for history', async () => {
  repository.setEnvironment({ online: true, active: true });
  request.mockResolvedValueOnce({ cards: [...catalog.cards, retired] });
  await controller.refresh();
  const shown = venues.flatMap(
    ({ id }) => controller.getSnapshot().queues[id]?.cards ?? [],
  );
  expect(shown).toHaveLength(catalog.cards.length);
  expect(shown.map((card) => card.id)).not.toContain(retired.id);
  expect(controller.findChallenge('retired-opener')).toMatchObject({
    text: 'Retired wording',
  });
  expect(controller.findChallenge(catalog.cards[0]!.challengeId)).toMatchObject(
    { text: 'Say hello.' },
  );
});
it('ignores late results after an account change', async () => {
  repository.setEnvironment({ online: true, active: true });
  const read = deferred<Catalog>();
  request.mockReturnValueOnce(read.promise);
  const refresh = controller.refresh();
  await new Promise((resolve) => setTimeout(resolve, 0));
  controller.changeAccount(null);
  read.resolve(catalog);
  await refresh;
  expect(controller.getSnapshot().queues).toEqual({});
  expect(repository.store.getState().catalog).toBeNull();
});
it('fences a slow save when the account changes and clears account completion context', async () => {
  await downloaded();

  const block = deferred<void>();
  storage.blocked = block;
  const saving = controller.complete(start);
  controller.changeAccount(null);
  block.resolve();
  await saving;
  expect(controller.getSnapshot().success).toBeNull();
  controller.changeAccount(owner);
  expect(controller.getSnapshot()).not.toHaveProperty('active');
  current = null;
  await controller.complete(start);
  await controller.refresh();
});
it('preserves the selected front card while refreshing its shared wording', async () => {
  await downloaded();
  controller.skip();

  await repository.cacheCatalog({
    cards: catalog.cards.map((c) => ({ ...c, text: 'New wording' })),
  });
  expect(controller.getSnapshot().queues.streets?.cards[0]?.id).toBe(
    'streets-1',
  );
  expect(controller.getSnapshot().queues.streets?.cards[0]?.text).toBe(
    'New wording',
  );
});
