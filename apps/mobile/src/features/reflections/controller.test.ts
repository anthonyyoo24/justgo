import { ReflectionController } from './controller';
import { AccountRepository } from '../../data/activity/repository';
import {
  memoryJournalBackend,
  memoryLocalJournal,
} from '../../../test-support/local-journal';
import {
  MemoryStorage,
  card,
  input,
  deferred,
  owner,
  today,
  uuid,
  zone,
} from '../../../test-support/journal';
let repository: AccountRepository;
let controller: ReflectionController;
let storage: MemoryStorage;
let finished: jest.Mock;
let current: boolean;
beforeEach(async () => {
  storage = new MemoryStorage();
  repository = new AccountRepository({
    accountId: owner,
    storage,
    localJournal: memoryLocalJournal(owner, storage),
    today,
    timeZone: zone,
  });
  repository.setEnvironment({ active: true, online: false });
  await repository.complete(input(), card);
  finished = jest.fn();
  current = true;
  controller = new ReflectionController(repository, uuid(1), finished, {
    id: () => uuid(2),
    isCurrent: () => current,
  });
  controller.connect();
});
afterEach(() => {
  controller.dispose();
  repository.dispose();
});
it.each([false, true])(
  'opens an editable reflection when delayed hydration supplies the attempt (saved reflection: %s)',
  async (editing) => {
    if (editing)
      await repository.submitReflection(uuid(1), uuid(8), {
        feeling: 'a_lot_better',
        text: 'Retained writing',
      });
    const raw = storage.values.get(`justgo:v1:${owner}:journal`)!;
    controller.dispose();
    repository.dispose();
    const read = deferred<string | null>();
    const getItem = storage.getItem.bind(storage);
    jest
      .spyOn(storage, 'getItem')
      .mockImplementation((key) =>
        key === `justgo:v1:${owner}:journal` ? read.promise : getItem(key),
      );
    repository = new AccountRepository({
      accountId: owner,
      storage,
      localJournal: memoryLocalJournal(owner, storage),
      today,
      timeZone: zone,
    });
    repository.setEnvironment({ active: true, online: false });
    const hydration = repository.hydrate();
    controller = new ReflectionController(repository, uuid(1), finished, {
      id: () => uuid(9),
    });
    controller.connect();
    expect(controller.getSnapshot().phase).toBe('missing');
    read.resolve(raw);
    await hydration;
    expect(controller.getSnapshot()).toMatchObject({
      phase: 'ready',
      editing,
      text: editing ? 'Retained writing' : '',
      feeling: editing ? 'a_lot_better' : null,
    });
    controller.setText('New explicit submission');
    await controller.submit();
    expect(repository.getAttempt(uuid(1))?.reflection?.text).toBe(
      'New explicit submission',
    );
    expect(finished).toHaveBeenCalledTimes(1);
  },
);

it('reconciles saved local writing when hydration finishes before subscription', async () => {
  await repository.submitReflection(uuid(1), uuid(8), {
    text: 'Rejected writing',
  });
  controller.dispose();
  repository.dispose();
  repository = new AccountRepository({
    accountId: owner,
    storage,
    localJournal: memoryLocalJournal(owner, storage),
    today,
    timeZone: zone,
  });
  repository.setEnvironment({ active: true, online: false });
  controller = new ReflectionController(repository, uuid(1), finished);
  expect(controller.getSnapshot().phase).toBe('missing');
  await repository.hydrate();
  controller.connect();
  expect(controller.getSnapshot()).toMatchObject({
    phase: 'ready',
    text: 'Rejected writing',
    editing: true,
  });
  expect(controller.getSnapshot().error).toBeNull();
  await controller.submit();
  expect(finished).toHaveBeenCalledTimes(1);
});
it('keeps typing private and skips an empty reflection exactly once', async () => {
  controller.setText('  ');
  await controller.submit();
  await controller.submit();
  expect(finished).toHaveBeenCalledTimes(1);
  expect(repository.store.getState().journal.operations).toHaveLength(1);
});
it('saves text with its whitespace and feeling only on explicit submission', async () => {
  controller.setFeeling('a_little_better');
  controller.setText(' I tried. ');
  expect(repository.getAttempt(uuid(1))?.reflection).toBeNull();
  await controller.submit();
  expect(repository.getAttempt(uuid(1))?.reflection).toMatchObject({
    feeling: 'a_little_better',
    text: ' I tried. ',
  });
  expect(finished).toHaveBeenCalledTimes(1);
});
it('offers keep editing, discard or save on dirty close without submitting a draft', async () => {
  controller.setText('Writing');
  controller.close();
  expect(controller.getSnapshot().dismissOpen).toBe(true);
  controller.keepEditing();
  expect(controller.getSnapshot().dismissOpen).toBe(false);
  controller.close();
  controller.discard();
  expect(finished).toHaveBeenCalledTimes(1);
  expect(repository.getAttempt(uuid(1))?.reflection).toBeNull();
});
it('clean close does not write and a disposed or missing editor cannot submit', async () => {
  controller.close();
  expect(finished).toHaveBeenCalledTimes(1);
  controller.dispose();
  await controller.submit();
  controller = new ReflectionController(repository, uuid(99), finished);
  controller.setFeeling('a_lot_better');
  controller.setText('missing');
  await controller.submit();
  expect(controller.getSnapshot().phase).toBe('missing');
  expect(finished).toHaveBeenCalledTimes(1);
});
it('coalesces dirty-close saves and preserves text typed during a slow write', async () => {
  controller.setText('First');
  controller.close();
  const block = deferred<void>();
  memoryJournalBackend(storage).beforeCommit = () => block.promise;
  const first = controller.submit();
  expect(controller.submit()).toBe(first);
  controller.close();
  controller.discard();
  controller.setFeeling('a_lot_better');
  controller.setText('Newer');
  block.resolve();
  await first;
  expect(finished).not.toHaveBeenCalled();
  expect(controller.getSnapshot()).toMatchObject({
    text: 'Newer',
    editing: true,
    submitting: false,
    dismissOpen: false,
  });
  expect(repository.getAttempt(uuid(1))?.reflection?.text).toBe('First');
});
it.each(['account change', 'unmount'])(
  'fences late reflection navigation after %s',
  async (boundary) => {
    controller.setText('First');
    const block = deferred<void>();
    memoryJournalBackend(storage).beforeCommit = () => block.promise;
    const work = controller.submit();
    if (boundary === 'account change') current = false;
    else controller.dispose();
    block.resolve();
    await work;
    expect(finished).not.toHaveBeenCalled();
  },
);
it('validates length and empty edits without losing the input', async () => {
  controller.setText('x'.repeat(10001));
  await controller.submit();
  expect(controller.getSnapshot().error).toMatch(/10,000/);
  expect(controller.getSnapshot().text).toHaveLength(10001);
  await repository.submitReflection(uuid(1), uuid(8), { text: 'Saved' });
  controller.dispose();
  controller = new ReflectionController(repository, uuid(1), finished, {
    id: () => uuid(9),
  });
  controller.setFeeling('a_lot_better');
  expect(controller.getSnapshot().feeling).toBe('a_lot_better');
  controller.setFeeling(null);
  controller.setText('');
  await controller.submit();
  expect(controller.getSnapshot().error).toBe(
    'Add a feeling or some text to keep this reflection.',
  );
  expect(repository.getAttempt(uuid(1))?.reflection?.text).toBe('Saved');
});
it('adds or changes a saved feeling, and follows a remote feeling only while it is untouched', async () => {
  await repository.submitReflection(uuid(1), uuid(7), { text: 'Saved' });
  controller.setFeeling('a_little_better');
  await controller.submit();
  expect(repository.getAttempt(uuid(1))?.reflection).toMatchObject({
    feeling: 'a_little_better',
    text: 'Saved',
  });
  controller.dispose();
  controller = new ReflectionController(repository, uuid(1), finished, {
    id: () => uuid(9),
  });
  controller.connect();
  controller.setText('Unsent');
  await repository.submitReflection(uuid(1), uuid(10), {
    feeling: 'a_lot_worse',
  });
  // The feeling here was untouched, so the newer saved one shows.
  expect(controller.getSnapshot()).toMatchObject({
    feeling: 'a_lot_worse',
    text: 'Unsent',
  });
  controller.setFeeling('about_the_same');
  await repository.submitReflection(uuid(1), uuid(11), {
    feeling: 'a_lot_better',
  });
  // A feeling picked here is kept and saved.
  expect(controller.getSnapshot().feeling).toBe('about_the_same');
  await controller.submit();
  expect(repository.getAttempt(uuid(1))?.reflection).toMatchObject({
    feeling: 'about_the_same',
    text: 'Unsent',
  });
});
it('edits text while preserving saved feelings, and adopts remote recovery only in an untouched editor', async () => {
  await repository.submitReflection(uuid(1), uuid(8), {
    feeling: 'a_lot_better',
    text: 'Saved',
  });
  expect(controller.getSnapshot()).toMatchObject({
    feeling: 'a_lot_better',
    text: 'Saved',
    editing: true,
  });
  controller.setText('Unsent');
  await repository.submitReflection(uuid(1), uuid(9), { text: 'Remote' });
  expect(controller.getSnapshot().text).toBe('Unsent');
  await controller.submit();
  expect(repository.getAttempt(uuid(1))?.reflection).toMatchObject({
    text: 'Unsent',
    feeling: 'a_lot_better',
  });
});
it('retains input after a refused submission and allows a corrected retry', async () => {
  const submit = jest
    .spyOn(repository, 'submitReflection')
    .mockRejectedValueOnce(new Error('refused'));
  controller.setText('Retained');
  await controller.submit();
  expect(controller.getSnapshot()).toMatchObject({
    text: 'Retained',
    submitting: false,
  });
  expect(controller.getSnapshot().error).toBeTruthy();
  await controller.submit();
  expect(submit).toHaveBeenCalledTimes(2);
  expect(finished).toHaveBeenCalledTimes(1);
});
it('retains input on phone-full failure, then retries locally', async () => {
  const database = memoryJournalBackend(storage);
  database.failCommit = true;
  controller.setFeeling('a_lot_better');
  controller.setText('Retained writing');
  await controller.submit();
  expect(finished).not.toHaveBeenCalled();
  expect(controller.getSnapshot()).toMatchObject({
    text: 'Retained writing',
    submitting: false,
  });
  expect(controller.getSnapshot().error).toMatch(/Free some storage/);
  database.failCommit = false;
  await controller.submit();
  repository.setEnvironment({ active: true, online: true });
  await repository.synchronize();
  expect(finished).toHaveBeenCalledTimes(1);
  expect(repository.getAttempt(uuid(1))?.reflection).toMatchObject({
    text: 'Retained writing',
    feeling: 'a_lot_better',
    revision: 1,
  });
});
it('reports a save only for a write that reached the phone', async () => {
  const saved = jest.fn();
  controller.dispose();
  controller = new ReflectionController(repository, uuid(1), finished, {
    id: () => uuid(2),
    isCurrent: () => current,
    onSaved: saved,
  });
  controller.connect();
  // A clean close and an empty skip write nothing.
  await controller.submit();
  expect(finished).toHaveBeenCalledTimes(1);
  controller.dispose();
  controller = new ReflectionController(repository, uuid(1), finished, {
    id: () => uuid(2),
    isCurrent: () => current,
    onSaved: saved,
  });
  controller.connect();
  const submit = jest
    .spyOn(repository, 'submitReflection')
    .mockRejectedValueOnce(new Error('refused'));
  controller.setText('Kept');
  await controller.submit();
  expect(saved).not.toHaveBeenCalled();
  await controller.submit();
  expect(submit).toHaveBeenCalledTimes(2);
  expect(saved).toHaveBeenCalledTimes(1);
});
