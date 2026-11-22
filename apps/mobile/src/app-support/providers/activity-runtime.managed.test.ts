import {
  completionAttemptSchema,
  type CompletionAttempt,
  type JournalSyncVersion,
} from '@justgo/contracts';
import { ActivityRuntime } from './activity-runtime';
import {
  AccountClient,
  type AccountSession,
} from '../../lib/network/account-client';
import { ApiError, createHttpClient } from '../../lib/network/http';
import {
  createDataSyncTransport,
  type DataSyncTransport,
} from '../../data/cloud/transport';
import { iCloudSync } from '../../platform/icloud/icloud-sync';
import {
  ICloudError,
  type ICloudCollection,
  type ICloudSync,
  type ICloudValue,
} from '../../platform/icloud/model';
import { clearExportFiles } from '../../platform/export/export-file';
import { clearBackupFiles } from '../../platform/backup/backup-file';
import { epochData } from '../../data/cloud/icloud-records';
import type { RestorableData } from '../../data/backup/data-backup';
import {
  MemoryStorage,
  attempt,
  card,
  input,
  owner,
  otherOwner,
  uuid,
  zone,
  deferred,
} from '../../../test-support/journal';
import { globalJournalBackend } from '../../../test-support/setup-global-local-journal';

jest.mock('expo-crypto', () => {
  const crypto = require('node:crypto') as typeof import('node:crypto');
  return {
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    digestStringAsync: (_algorithm: string, value: string) =>
      Promise.resolve(crypto.createHash('sha256').update(value).digest('hex')),
    randomUUID: crypto.randomUUID,
  };
});
jest.mock('../../data/cloud/transport', () => ({
  createDataSyncTransport: jest.fn(),
}));
jest.mock('../../platform/icloud/icloud-sync', () => ({
  iCloudSync: {
    status: jest.fn(),
    setEnabled: jest.fn(),
    read: jest.fn(),
    write: jest.fn(),
    reset: jest.fn(),
    close: jest.fn(),
    purge: jest.fn(),
    subscribe: jest.fn(),
    dispose: jest.fn(),
  },
}));
jest.mock('../../platform/export/export-file', () => ({
  clearExportFiles: jest.fn(),
}));
jest.mock('../../platform/backup/backup-file', () => ({
  clearBackupFiles: jest.fn(),
}));

function server() {
  let epoch = 0;
  const attempts = new Map<string, CompletionAttempt>();
  const versions = new Map<string, JournalSyncVersion>();
  const tombstones = new Set<string>();
  const check = (
    expected: number,
    ids: string[] = [],
    restoreDeleted?: boolean,
  ) => {
    if (expected !== epoch) throw new ApiError('DATA_EPOCH_CHANGED');
    if (!restoreDeleted && ids.some((id) => tombstones.has(id)))
      throw new ApiError('DATA_DELETED');
  };
  const transport: DataSyncTransport = {
    completions: jest.fn(async () => ({
      dataEpoch: epoch,
      attempts: [...attempts.values()],
      nextCursor: null,
    })),
    versions: jest.fn(async () => ({
      dataEpoch: epoch,
      versions: [...versions.values()],
      nextCursor: null,
    })),
    putCompletions: jest.fn(async (request) => {
      check(
        request.expectedEpoch,
        request.attempts.map((attempt) => attempt.id),
        request.restoreDeleted,
      );
      let added = 0;
      for (const attempt of request.attempts)
        if (!attempts.has(attempt.id)) {
          attempts.set(attempt.id, attempt);
          added++;
        }
      return {
        dataEpoch: epoch,
        attempts: request.attempts,
        added,
        identical: request.attempts.length - added,
      };
    }),
    putVersions: jest.fn(async (request) => {
      check(
        request.expectedEpoch,
        request.versions.map((version) => version.attemptId),
        request.restoreDeleted,
      );
      let saved = 0;
      for (const version of request.versions)
        if (!versions.has(version.versionId)) {
          versions.set(version.versionId, version);
          saved++;
        }
      return {
        dataEpoch: epoch,
        versions: request.versions,
        saved,
        identical: request.versions.length - saved,
      };
    }),
    deleteData: jest.fn(async (expected) => {
      check(expected);
      epoch++;
      attempts.clear();
      versions.clear();
      return { dataEpoch: epoch, deletedAt: '2026-10-20T12:00:00.000Z' };
    }),
  };
  return { transport, attempts, versions, tombstones };
}

function apple() {
  type Zone = {
    generation: string;
    revision: number;
    wasReset: boolean;
    closed: boolean;
    records: Map<string, ICloudValue>;
  };
  const zones = new Map<string, Zone>();
  let serial = 800;
  let enabled = true;
  let onWrite: ((records: readonly ICloudValue[]) => void) | null = null;
  const zone = (collection: ICloudCollection) => {
    let current = zones.get(collection);
    if (!current) {
      current = {
        generation: uuid(serial++),
        revision: 0,
        wasReset: false,
        closed: false,
        records: new Map(),
      };
      zones.set(collection, current);
    }
    return current;
  };
  const transport: ICloudSync = {
    status: jest.fn(async () => ({
      status: 'available' as const,
      accountToken: 'a'.repeat(64),
      enabled,
    })),
    setEnabled: jest.fn(async (value: boolean) => {
      enabled = value;
    }),
    read: jest.fn(async ({ collection }) => {
      const current = zone(collection);
      return {
        generation: current.generation,
        revision: String(current.revision),
        wasReset: current.wasReset,
        closed: current.closed,
        records: [...current.records.values()],
        cursor: 'finished',
        hasMore: false,
      };
    }),
    write: jest.fn(async ({ collection, generation, records }) => {
      const current = zone(collection);
      if (current.closed) throw new ICloudError('COLLECTION_DELETED');
      if (generation !== current.generation)
        throw new ICloudError('STALE_GENERATION');
      for (const record of records) current.records.set(record.id, record);
      current.revision++;
      onWrite?.(records);
      return { generation };
    }),
    reset: jest.fn(async ({ collection, generation, expectedRevision }) => {
      const current = zone(collection);
      if (current.closed) throw new ICloudError('COLLECTION_DELETED');
      if (generation !== current.generation)
        throw new ICloudError('STALE_GENERATION');
      if (
        expectedRevision !== undefined &&
        expectedRevision !== String(current.revision)
      )
        throw new ICloudError('CONFLICT');
      current.generation = uuid(serial++);
      current.wasReset = true;
      current.records.clear();
      current.revision++;
      return { generation: current.generation };
    }),
    close: jest.fn(async ({ collection, generation }) => {
      const current = zone(collection);
      if (!current.closed) {
        if (generation !== current.generation)
          throw new ICloudError('STALE_GENERATION');
        current.generation = uuid(serial++);
        current.wasReset = true;
        current.closed = true;
        current.records.clear();
      }
      return { generation: current.generation };
    }),
    purge: jest.fn(async ({ collection }) => ({
      generation: zone(collection).generation,
      cursor: 'purged',
      hasMore: false,
    })),
    subscribe: () => () => {},
    dispose: () => {},
    withMaintenance: async (token, action) => {
      const status = await transport.status();
      if (status.accountToken !== token)
        throw new ICloudError('ACCOUNT_CHANGED');
      await action({
        ...transport,
        status: async () => ({ ...status, enabled: true }),
      });
    },
  };
  return {
    transport,
    zone,
    watchWrites: (listener: typeof onWrite) => {
      onWrite = listener;
    },
  };
}

const servers = new Map<string, ReturnType<typeof server>>();
const runtimes: { runtime: ActivityRuntime; client: AccountClient }[] = [];
let cloud: ReturnType<typeof apple>;
function setup(storage = new MemoryStorage()) {
  let session: AccountSession | null = null;
  const fetcher = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>(
    async () => {
      throw new Error(
        'Unexpected HTTP request in isolated managed runtime test',
      );
    },
  );
  const client = new AccountClient(
    createHttpClient('http://127.0.0.1:1', fetcher),
    {
      current: () => session,
      renew: () => Promise.reject(new ApiError('UNAUTHORIZED')),
      reject: () => {},
    },
  );
  const runtime = new ActivityRuntime(client, storage, {
    timeZone: () => zone,
  });
  runtime.setEnvironment({ active: true, online: false });
  runtimes.push({ runtime, client });
  const activate = async (
    id: string,
    mode: 'local' | 'cloud',
    kind: 'guest' | 'account',
  ) => {
    session =
      mode === 'cloud'
        ? { userId: id, token: 'synthetic-managed-session' }
        : null;
    client.changeAccount(session?.userId ?? null);
    client.changeCollection(id);
    runtime.changeAccount(id, mode, kind);
    const repository = runtime.getRepository();
    if (!repository) throw new Error('Missing isolated repository');
    await repository.hydrate();
    return repository;
  };
  return { runtime, client, storage, fetcher, activate };
}
beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-10-20T14:00:00.000Z'));
  servers.clear();
  cloud = apple();
  Object.assign(iCloudSync, cloud.transport);
  jest
    .mocked(createDataSyncTransport)
    .mockReset()
    .mockImplementation((_client, id) => {
      let current = servers.get(id);
      if (!current) {
        current = server();
        servers.set(id, current);
      }
      return current.transport;
    });
  jest.mocked(clearExportFiles).mockReset().mockResolvedValue(undefined);
  jest.mocked(clearBackupFiles).mockReset();
});
afterEach(async () => {
  runtimes.splice(0).forEach(({ runtime, client }) => {
    runtime.dispose();
    client.changeAccount(null);
  });
  await jest.advanceTimersByTimeAsync(0);
  expect(jest.getTimerCount()).toBe(0);
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('runs optional iCloud delivery from guest local saves without a JustGO session or account upload', async () => {
  const { runtime, activate, fetcher } = setup();
  const repository = await activate(owner, 'local', 'guest');
  runtime.setEnvironment({ active: true, online: true });
  await repository.synchronize();
  const completed = deferred<void>();
  cloud.watchWrites((records) => {
    if (
      records.some((record) => JSON.parse(record.value).kind === 'completion')
    )
      completed.resolve();
  });
  await repository.complete(input(), card);
  await completed.promise;
  await repository.synchronize();
  const reflected = deferred<void>();
  cloud.watchWrites((records) => {
    if (records.some((record) => JSON.parse(record.value).kind === 'journal'))
      reflected.resolve();
  });
  await repository.submitReflection(uuid(1), uuid(2), {
    text: 'Synthetic guest writing',
  });
  await reflected.promise;
  await repository.synchronize();
  expect(cloud.zone('guest').records.size).toBe(2);
  expect(servers.get(owner)?.transport.completions).not.toHaveBeenCalled();
  expect(servers.get(owner)?.transport.putCompletions).not.toHaveBeenCalled();
  expect(fetcher).not.toHaveBeenCalled();
});

it('imports while signed out and restores the import, deleted records included, at the next sign-in', async () => {
  const { runtime, activate } = setup();
  const phone = await activate(otherOwner, 'local', 'guest');
  await phone.complete(input(), card);
  await phone.submitReflection(uuid(1), uuid(2), {
    text: 'Imported while signed out',
  });
  const snapshot = await phone.snapshotData();
  const backup: RestorableData = {
    owner: { id: owner, kind: 'account' },
    exportedAt: '2026-10-20T14:00:00.000Z',
    attempts: snapshot.attempts,
    journal: {
      entries: snapshot.journal.entries.map((entry) => ({
        ...entry,
        accountId: owner,
      })),
      alternatives: [],
    },
    preferences: null,
    legacyJournalOnly: false,
  };
  const repository = await activate(owner, 'local', 'account');
  const remote = servers.get(owner)!;
  remote.tombstones.add(uuid(1));
  await runtime.importData(backup);
  expect((await repository.snapshotData()).attempts).toHaveLength(1);
  expect((await repository.snapshotJournal()).entries[0]?.reflection.text).toBe(
    'Imported while signed out',
  );
  expect(remote.transport.putCompletions).not.toHaveBeenCalled();
  await activate(owner, 'cloud', 'account');
  runtime.setEnvironment({ active: true, online: true });
  await repository.synchronize();
  expect([...remote.attempts.keys()]).toEqual([uuid(1)]);
  expect(
    [...remote.versions.values()].map((version) => version.reflection.text),
  ).toEqual(['Imported while signed out']);
  expect(remote.transport.putCompletions).toHaveBeenLastCalledWith(
    expect.objectContaining({ restoreDeleted: true }),
    expect.anything(),
  );
});

it('adopts phone writing once, retires its source and syncs later signed-out edits to the same account', async () => {
  const { runtime, activate, storage } = setup();
  const guest = await activate(otherOwner, 'local', 'guest');
  await guest.complete(input(), card);
  await guest.submitReflection(uuid(1), uuid(2), {
    text: 'Phone writing before sign-in',
  });
  await runtime.mergeGuestData(otherOwner, owner, {
    userId: owner,
    token: 'fixture-session',
  });
  // No late source write can slip between copying and the durable identity switch.
  await expect(guest.complete(input(2), card)).rejects.toMatchObject({
    code: 'ACCOUNT_CHANGED',
  });
  const target = await activate(owner, 'cloud', 'account');
  await runtime.retireGuestData(otherOwner);
  expect((await target.snapshotData()).attempts).toHaveLength(1);
  expect((await target.snapshotJournal()).entries[0]?.reflection.text).toBe(
    'Phone writing before sign-in',
  );
  expect(
    [...storage.values.keys()].some((key) =>
      key.startsWith(`justgo:v1:${otherOwner}:`),
    ),
  ).toBe(false);
  expect(cloud.zone('guest').records.size).toBe(0);
  const server = servers.get(owner)!;
  const before = server.versions.size;
  const signedOut = await activate(owner, 'local', 'account');
  await signedOut.submitReflection(uuid(1), uuid(3), {
    text: 'Edited while signed out',
  });
  expect(server.versions.size).toBe(before);
  await activate(owner, 'cloud', 'account');
  runtime.setEnvironment({ active: true, online: true });
  await target.synchronize();
  expect(server.attempts.size).toBe(1);
  expect(
    [...server.versions.values()].some(
      (version) => version.reflection.text === 'Edited while signed out',
    ),
  ).toBe(true);
});

it.each(['guest', 'account'] as const)(
  'never copies %s admission metadata into the adopting account',
  async (kind) => {
    const { runtime, activate, storage } = setup();
    const guest = await activate(otherOwner, 'local', kind);
    await guest.complete(input(), card);
    await guest.submitReflection(uuid(1), uuid(2), { text: 'Adopted' });
    const origin = 'https://admission-sentinel.test';
    await storage.setItem(
      `justgo:v1:${otherOwner}:access:${kind}:${encodeURIComponent(origin)}`,
      JSON.stringify({
        version: 1,
        origin,
        owner: { id: otherOwner, kind },
        receivedAt: Date.now(),
      }),
    );
    await runtime.mergeGuestData(
      otherOwner,
      owner,
      { userId: owner, token: 'fixture-session' },
      kind,
    );
    const target = await activate(owner, 'cloud', 'account');
    expect(
      (await target.snapshotJournal()).entries[0]?.reflection.text,
    ).toContain('Adopted');
    // The guest's own key stays until retirement; nothing else may hold admission.
    expect(
      [...storage.values].filter(
        ([key, value]) =>
          !key.startsWith(`justgo:v1:${otherOwner}:`) &&
          (key.includes(':access:') || value.includes('admission-sentinel')),
      ),
    ).toEqual([]);
    const server = servers.get(owner)!;
    const uploaded = JSON.stringify([
      ...server.attempts.values(),
      ...server.versions.values(),
    ]);
    expect(uploaded).toContain('Adopted');
    expect(uploaded).not.toContain('admission-sentinel');
    // #387: the iCloud records written for the account carry none of it either.
    runtime.setEnvironment({ active: true, online: true });
    await target.synchronize();
    await runtime.getICloudCoordinator()!.synchronize();
    const written = jest
      .mocked(cloud.transport.write)
      .mock.calls.filter(([{ collection }]) => collection !== 'guest')
      .flatMap(([{ records }]) => records.map((record) => record.value));
    expect(written.join('\n')).toContain('Adopted');
    expect(written.join('\n')).not.toContain('admission-sentinel');
  },
);

it('keeps source writing through adoption failure and fences concurrent new submissions until retry', async () => {
  const { runtime, activate } = setup();
  const guest = await activate(otherOwner, 'local', 'guest');
  await guest.complete(input(), card);
  const gate = deferred<void>();
  const entered = deferred<void>();
  const destination = server();
  servers.set(owner, destination);
  jest
    .spyOn(destination.transport, 'completions')
    .mockImplementationOnce(async () => {
      entered.resolve();
      await gate.promise;
      throw new ApiError('NETWORK');
    });
  const adopting = runtime.mergeGuestData(otherOwner, owner, {
    userId: owner,
    token: 'fixture-session',
  });
  const result = expect(adopting).rejects.toMatchObject({ code: 'NETWORK' });
  await entered.promise;
  await expect(guest.complete(input(2), card)).rejects.toMatchObject({
    code: 'UNAVAILABLE',
  });
  gate.resolve();
  await result;
  expect((await guest.snapshotData()).attempts).toHaveLength(1);
  await guest.submitReflection(uuid(1), uuid(2), {
    text: 'Saved after interrupted sign-in',
  });
  await runtime.mergeGuestData(otherOwner, owner, {
    userId: owner,
    token: 'fixture-session',
  });
  const target = await activate(owner, 'cloud', 'account');
  expect((await target.snapshotJournal()).entries[0]?.reflection.text).toBe(
    'Saved after interrupted sign-in',
  );
});

it('keeps fresh account writing after adoption advances a previously cached deletion epoch', async () => {
  const { runtime, activate } = setup();
  await cloud.transport.setEnabled(false);
  const guest = await activate(otherOwner, 'local', 'guest');
  await guest.complete(input(), card);
  const target = await activate(owner, 'cloud', 'account');
  runtime.setEnvironment({ active: true, online: true });
  await target.synchronize();
  runtime.setEnvironment({ active: true, online: false });
  const destination = servers.get(owner)!;
  await destination.transport.deleteData(0, new AbortController().signal);

  await activate(otherOwner, 'local', 'guest');
  await runtime.mergeGuestData(otherOwner, owner, {
    userId: owner,
    token: 'fixture-session',
  });
  await activate(owner, 'cloud', 'account');
  await runtime.retireGuestData(otherOwner);
  await target.complete(input(3), card);
  await target.submitReflection(uuid(3), uuid(4), {
    text: 'New writing after the account handover',
  });

  runtime.setEnvironment({ active: true, online: true });
  await target.synchronize();
  expect(
    (await target.snapshotData()).attempts.map(({ id }) => id).sort(),
  ).toEqual([uuid(1), uuid(3)].sort());
  expect(destination.attempts.has(uuid(3))).toBe(true);
  expect(
    [...destination.versions.values()].some(
      (version) =>
        version.reflection.text === 'New writing after the account handover',
    ),
  ).toBe(true);
});

it('finishes an already accepted target clear before copying guest writing into that account', async () => {
  const { runtime, activate, storage } = setup();
  await cloud.transport.setEnabled(false);
  const guest = await activate(otherOwner, 'local', 'guest');
  await guest.complete(input(), card);
  await guest.submitReflection(uuid(1), uuid(2), {
    text: 'Guest writing retained after a pending account clear',
  });
  const target = await activate(owner, 'cloud', 'account');
  runtime.setEnvironment({ active: true, online: true });
  await target.synchronize();
  await jest.advanceTimersByTimeAsync(0);
  const destination = servers.get(owner)!;
  await destination.transport.deleteData(0, new AbortController().signal);

  const clearing = deferred<void>();
  const releaseClear = deferred<void>();
  const write = storage.setItem.bind(storage);
  let blockNextClear = true;
  jest.spyOn(storage, 'setItem').mockImplementation(async (key, value) => {
    if (
      blockNextClear &&
      key === `justgo:v1:${owner}:cloud-sync` &&
      (JSON.parse(value) as { clearing?: boolean }).clearing
    ) {
      blockNextClear = false;
      clearing.resolve();
      await releaseClear.promise;
    }
    await write(key, value);
  });
  const previousSync = target.synchronize().catch((error: unknown) => error);
  await clearing.promise;
  let copied = false;
  const adoption = runtime
    .mergeGuestData(otherOwner, owner, {
      userId: owner,
      token: 'fixture-session',
    })
    .then(() => {
      copied = true;
    });
  let copiedWhileClearing: boolean;
  let uploadsWhileClearing: number;
  try {
    await jest.advanceTimersByTimeAsync(0);
    copiedWhileClearing = copied;
    uploadsWhileClearing = jest.mocked(destination.transport.putCompletions)
      .mock.calls.length;
  } finally {
    releaseClear.resolve();
  }
  const previousResult = await previousSync;
  await adoption;
  expect(previousResult).toMatchObject({ code: 'CANCELLED' });
  expect(copiedWhileClearing).toBe(false);
  expect(uploadsWhileClearing).toBe(0);
  await activate(owner, 'cloud', 'account');
  await runtime.retireGuestData(otherOwner);
  expect((await target.snapshotData()).attempts.map(({ id }) => id)).toEqual([
    uuid(1),
  ]);
  expect((await target.snapshotJournal()).entries[0]?.reflection.text).toBe(
    'Guest writing retained after a pending account clear',
  );
  expect(destination.attempts.has(uuid(1))).toBe(true);
});

it('copies guest writing accepted before sign-in only after it finishes saving', async () => {
  const { runtime, activate, storage } = setup();
  await cloud.transport.setEnabled(false);
  const guest = await activate(otherOwner, 'local', 'guest');
  await guest.complete(input(), card);
  const destination = server();
  servers.set(owner, destination);

  const journalBackend = globalJournalBackend();
  const reflectionCommitting = deferred<void>();
  const releaseReflection = deferred<void>();
  journalBackend.beforeCommit = async () => {
    journalBackend.beforeCommit = null;
    reflectionCommitting.resolve();
    await releaseReflection.promise;
  };
  const reflecting = guest.submitReflection(uuid(1), uuid(2), {
    text: 'Reflection accepted just before sign-in',
  });
  await reflectionCommitting.promise;

  const completionSaving = deferred<void>();
  const releaseCompletion = deferred<void>();
  const write = storage.setItem.bind(storage);
  let holdNextSave = true;
  jest.spyOn(storage, 'setItem').mockImplementation(async (key, value) => {
    if (holdNextSave && key === `justgo:v1:${otherOwner}:journal`) {
      holdNextSave = false;
      completionSaving.resolve();
      await releaseCompletion.promise;
    }
    await write(key, value);
  });
  const completing = guest.complete(input(3), card);
  await completionSaving.promise;

  const adoption = runtime.mergeGuestData(otherOwner, owner, {
    userId: owner,
    token: 'fixture-session',
  });
  let uploadsWhileCompletionSaving: number;
  try {
    await jest.advanceTimersByTimeAsync(0);
    releaseReflection.resolve();
    await jest.advanceTimersByTimeAsync(0);
    uploadsWhileCompletionSaving = jest.mocked(
      destination.transport.putCompletions,
    ).mock.calls.length;
  } finally {
    releaseReflection.resolve();
    releaseCompletion.resolve();
  }
  expect(uploadsWhileCompletionSaving).toBe(0);
  await expect(reflecting).resolves.toMatchObject({
    reflection: { text: 'Reflection accepted just before sign-in' },
  });
  await expect(completing).resolves.toMatchObject({ id: uuid(3) });
  await adoption;

  const target = await activate(owner, 'cloud', 'account');
  await runtime.retireGuestData(otherOwner);
  expect(
    (await target.snapshotData()).attempts.map(({ id }) => id).sort(),
  ).toEqual([uuid(1), uuid(3)]);
  expect((await target.snapshotJournal()).entries[0]?.reflection.text).toBe(
    'Reflection accepted just before sign-in',
  );
  expect([...destination.attempts.keys()].sort()).toEqual([uuid(1), uuid(3)]);
});

it('keeps the guest source and its retry when a reflection accepted before sign-in fails to save', async () => {
  const { runtime, activate } = setup();
  await cloud.transport.setEnabled(false);
  const guest = await activate(otherOwner, 'local', 'guest');
  await guest.complete(input(), card);
  const destination = server();
  servers.set(owner, destination);

  const journalBackend = globalJournalBackend();
  const reflectionCommitting = deferred<void>();
  const failReflection = deferred<void>();
  journalBackend.beforeCommit = async () => {
    journalBackend.beforeCommit = null;
    reflectionCommitting.resolve();
    await failReflection.promise;
    throw new Error('Synthetic reflection commit failure');
  };
  const reflecting = guest.submitReflection(uuid(1), uuid(2), {
    text: 'Reflection that failed just before sign-in',
  });
  const reflectionResult = expect(reflecting).rejects.toMatchObject({
    code: 'STORAGE',
  });
  await reflectionCommitting.promise;
  const adoption = runtime.mergeGuestData(otherOwner, owner, {
    userId: owner,
    token: 'fixture-session',
  });
  const adoptionResult = expect(adoption).rejects.toMatchObject({
    code: 'STORAGE',
  });
  await jest.advanceTimersByTimeAsync(0);
  failReflection.resolve();
  await reflectionResult;
  await adoptionResult;
  expect(destination.transport.putCompletions).not.toHaveBeenCalled();

  await guest.submitReflection(uuid(1), uuid(2), {
    text: 'Reflection that failed just before sign-in',
  });
  await runtime.mergeGuestData(otherOwner, owner, {
    userId: owner,
    token: 'fixture-session',
  });
  const target = await activate(owner, 'cloud', 'account');
  await runtime.retireGuestData(otherOwner);
  expect((await target.snapshotJournal()).entries[0]?.reflection.text).toBe(
    'Reflection that failed just before sign-in',
  );
  expect([...destination.attempts.keys()]).toEqual([uuid(1)]);
});

function holdLocalClear(accountId: string) {
  const backend = globalJournalBackend();
  const clearing = deferred<void>();
  const release = deferred<void>();
  const deleteOwned = backend.deleteOwned.bind(backend);
  jest.spyOn(backend, 'deleteOwned').mockImplementation(async (id) => {
    if (id === accountId) {
      clearing.resolve();
      await release.promise;
    }
    await deleteOwned(id);
  });
  return { clearing: clearing.promise, release: () => release.resolve() };
}

it('copies the guest source only after its accepted iCloud clear finishes', async () => {
  const { runtime, activate } = setup();
  const guest = await activate(otherOwner, 'local', 'guest');
  runtime.setEnvironment({ active: true, online: true });
  await guest.complete(input(), card);
  await guest.synchronize();
  await jest.advanceTimersByTimeAsync(0);
  const destination = server();
  servers.set(owner, destination);
  await cloud.transport.reset({
    collection: 'guest',
    generation: cloud.zone('guest').generation,
  });

  const hold = holdLocalClear(otherOwner);
  const acceptedClear = runtime
    .getICloudCoordinator()!
    .synchronize()
    .catch((error: unknown) => error);
  await hold.clearing;
  let copied = false;
  const adoption = runtime
    .mergeGuestData(otherOwner, owner, {
      userId: owner,
      token: 'fixture-session',
    })
    .then(() => {
      copied = true;
    });
  let copiedWhileClearing: boolean;
  let uploadsWhileClearing: number;
  try {
    await jest.advanceTimersByTimeAsync(0);
    copiedWhileClearing = copied;
    uploadsWhileClearing = jest.mocked(destination.transport.putCompletions)
      .mock.calls.length;
  } finally {
    hold.release();
  }
  expect(await acceptedClear).toMatchObject({ code: 'DISABLED' });
  await adoption;
  expect(copiedWhileClearing).toBe(false);
  expect(uploadsWhileClearing).toBe(0);
  const target = await activate(owner, 'cloud', 'account');
  await runtime.retireGuestData(otherOwner);
  expect((await target.snapshotData()).attempts).toEqual([]);
  expect(destination.attempts.size).toBe(0);
});

it("finishes the target account's accepted iCloud clear before copying guest writing into it", async () => {
  const { runtime, activate } = setup();
  await cloud.transport.setEnabled(false);
  const guest = await activate(otherOwner, 'local', 'guest');
  await guest.complete(input(), card);
  const destination = server();
  servers.set(owner, destination);
  await destination.transport.deleteData(0, new AbortController().signal);
  const collection = `account:${owner}` as const;
  cloud.zone(collection).records.set(uuid(900), {
    id: uuid(900),
    value: JSON.stringify(epochData(collection, 1)),
  });
  const target = await activate(owner, 'local', 'account');
  await cloud.transport.setEnabled(true, async () => {});

  const hold = holdLocalClear(owner);
  runtime.setEnvironment({ active: true, online: true });
  const acceptedClear = runtime
    .getICloudCoordinator()!
    .synchronize()
    .catch((error: unknown) => error);
  await hold.clearing;
  await cloud.transport.setEnabled(false);
  let copied = false;
  const adoption = runtime
    .mergeGuestData(otherOwner, owner, {
      userId: owner,
      token: 'fixture-session',
    })
    .then(() => {
      copied = true;
    });
  let copiedWhileClearing: boolean;
  let uploadsWhileClearing: number;
  try {
    await jest.advanceTimersByTimeAsync(0);
    copiedWhileClearing = copied;
    uploadsWhileClearing = jest.mocked(destination.transport.putCompletions)
      .mock.calls.length;
  } finally {
    hold.release();
  }
  expect(await acceptedClear).toMatchObject({ code: 'DISABLED' });
  await adoption;
  expect(copiedWhileClearing).toBe(false);
  expect(uploadsWhileClearing).toBe(0);
  await activate(owner, 'cloud', 'account');
  await runtime.retireGuestData(otherOwner);
  expect((await target.snapshotData()).attempts.map(({ id }) => id)).toEqual([
    uuid(1),
  ]);
  expect([...destination.attempts.keys()]).toEqual([uuid(1)]);
});

it('adopts parked guest writing into another account without moving the previously selected account data', async () => {
  const { runtime, activate } = setup();
  await cloud.transport.setEnabled(false);
  const guest = await activate(otherOwner, 'local', 'guest');
  await guest.complete(input(), card);
  await guest.submitReflection(uuid(1), uuid(2), {
    text: 'Guest writing for the chosen account',
  });
  const previousAccount = await activate(owner, 'local', 'account');
  await previousAccount.complete(input(3), card);
  await previousAccount.submitReflection(uuid(3), uuid(4), {
    text: 'Private writing from the previous account',
  });
  const nextOwner = uuid(900);
  await runtime.mergeGuestData(otherOwner, nextOwner, {
    userId: nextOwner,
    token: 'fixture-session',
  });
  const nextAccount = await activate(nextOwner, 'cloud', 'account');
  await runtime.retireGuestData(otherOwner);
  expect(
    (await nextAccount.snapshotData()).attempts.map(({ id }) => id),
  ).toEqual([uuid(1)]);
  expect(
    (await nextAccount.snapshotJournal()).entries[0]?.reflection.text,
  ).toBe('Guest writing for the chosen account');
  expect([...servers.get(nextOwner)!.attempts.keys()]).toEqual([uuid(1)]);

  await activate(owner, 'local', 'account');
  expect(
    (await previousAccount.snapshotData()).attempts.map(({ id }) => id),
  ).toEqual([uuid(3)]);
  expect(
    (await previousAccount.snapshotJournal()).entries[0]?.reflection.text,
  ).toBe('Private writing from the previous account');
  expect(servers.get(owner)?.transport.putCompletions).not.toHaveBeenCalled();
});

it('adopts a signed-out account collection into whichever account signs in next (#492)', async () => {
  const { runtime, activate, storage } = setup();
  await cloud.transport.setEnabled(false);
  const previous = await activate(owner, 'local', 'account');
  await previous.complete(input(), card);
  await previous.submitReflection(uuid(1), uuid(2), {
    text: 'Phone writing saved under the first account',
  });
  const nextOwner = uuid(900);
  await runtime.mergeGuestData(
    owner,
    nextOwner,
    { userId: nextOwner, token: 'fixture-session' },
    'account',
  );
  // The copy is final, so no late source write can slip in before retirement.
  await expect(previous.complete(input(2), card)).rejects.toMatchObject({
    code: 'ACCOUNT_CHANGED',
  });
  const next = await activate(nextOwner, 'cloud', 'account');
  await runtime.retireGuestData(owner);
  expect((await next.snapshotData()).attempts.map(({ id }) => id)).toEqual([
    uuid(1),
  ]);
  expect((await next.snapshotJournal()).entries[0]?.reflection.text).toBe(
    'Phone writing saved under the first account',
  );
  expect([...servers.get(nextOwner)!.attempts.keys()]).toEqual([uuid(1)]);
  expect(servers.get(owner)?.transport.putCompletions).not.toHaveBeenCalled();
  expect(
    [...storage.values.keys()].some((key) =>
      key.startsWith(`justgo:v1:${owner}:`),
    ),
  ).toBe(false);
});

it.each(['guest', 'account'] as const)(
  'keeps the phone deck on the phone when a %s collection moves into the account that signs in',
  async (sourceKind) => {
    const { runtime, activate, storage } = setup();
    await cloud.transport.setEnabled(false);
    const source = await activate(otherOwner, 'local', sourceKind);
    await source.complete(input(), card);
    const deck = { selected: 'gym' as const, orders: { gym: [card.id] } };
    source.deckPreferences.save(deck);
    await source.deckPreferences.settled();
    await runtime.mergeGuestData(
      otherOwner,
      owner,
      { userId: owner, token: 'fixture-session' },
      sourceKind,
    );
    const target = await activate(owner, 'cloud', 'account');
    await runtime.retireGuestData(otherOwner);
    expect(await target.deckPreferences.read()).toEqual(deck);
    expect(
      JSON.parse(storage.values.get(`justgo:v1:${owner}:decks`) ?? 'null'),
    ).toEqual({ version: 1, accountId: owner, ...deck });
    expect(storage.values.has(`justgo:v1:${otherOwner}:decks`)).toBe(false);
  },
);

it('refuses an account collection with a pending delete-all before binding any owner, then finishes the deletion under its own account', async () => {
  const { runtime, activate, storage } = setup();
  const source = await activate(owner, 'cloud', 'account');
  await source.complete(input(), card);
  runtime.setEnvironment({ active: true, online: true });
  await source.synchronize();
  jest
    .spyOn(servers.get(owner)!.transport, 'deleteData')
    .mockRejectedValueOnce(new ApiError('UNAVAILABLE'));
  await expect(runtime.deleteAllData()).rejects.toMatchObject({
    code: 'UNAVAILABLE',
  });
  // The person logs out and another account signs in.
  runtime.changeAccount(owner, 'local', 'account');
  const nextOwner = uuid(900);
  const destination = server();
  servers.set(nextOwner, destination);
  const beforeCopy = jest.fn(async () => {});
  await expect(
    runtime.mergeGuestData(
      owner,
      nextOwner,
      { userId: nextOwner, token: 'fixture-session' },
      'account',
      beforeCopy,
    ),
  ).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  expect(beforeCopy).not.toHaveBeenCalled();
  expect(destination.transport.putCompletions).not.toHaveBeenCalled();
  // Signing back into the source account finishes its deletion.
  await activate(owner, 'cloud', 'account');
  await runtime.deleteAllData();
  expect(storage.values.has(`justgo:v1:${owner}:delete-all-pending`)).toBe(
    false,
  );
  expect(servers.get(owner)!.attempts.size).toBe(0);
});

it('binds the copy before any of the account collection leaves the phone', async () => {
  const { runtime, activate } = setup();
  await cloud.transport.setEnabled(false);
  const source = await activate(owner, 'local', 'account');
  await source.complete(input(), card);
  const nextOwner = uuid(900);
  const destination = server();
  servers.set(nextOwner, destination);
  const uploadsAtBind: number[] = [];
  await runtime.mergeGuestData(
    owner,
    nextOwner,
    { userId: nextOwner, token: 'fixture-session' },
    'account',
    async () => {
      uploadsAtBind.push(
        (destination.transport.putCompletions as jest.Mock).mock.calls.length,
      );
    },
  );
  expect(uploadsAtBind).toEqual([0]);
  expect([...destination.attempts.keys()]).toEqual([uuid(1)]);
});

it("finishes the source account's accepted delete-all clear before copying its collection into another account", async () => {
  const { runtime, activate, storage } = setup();
  await cloud.transport.setEnabled(false);
  const source = await activate(owner, 'cloud', 'account');
  runtime.setEnvironment({ active: true, online: true });
  await source.complete(input(), card);
  await source.synchronize();
  await jest.advanceTimersByTimeAsync(0);
  // Another device deletes the first account's data.
  await servers
    .get(owner)!
    .transport.deleteData(0, new AbortController().signal);

  const clearing = deferred<void>();
  const releaseClear = deferred<void>();
  const write = storage.setItem.bind(storage);
  let blockNextClear = true;
  jest.spyOn(storage, 'setItem').mockImplementation(async (key, value) => {
    if (
      blockNextClear &&
      key === `justgo:v1:${owner}:cloud-sync` &&
      (JSON.parse(value) as { clearing?: boolean }).clearing
    ) {
      blockNextClear = false;
      clearing.resolve();
      await releaseClear.promise;
    }
    await write(key, value);
  });
  const acceptedClear = source.synchronize().catch((error: unknown) => error);
  await clearing.promise;
  // The person signs out while that clear is still saving.
  runtime.changeAccount(owner, 'local', 'account');
  const nextOwner = uuid(900);
  const destination = server();
  servers.set(nextOwner, destination);
  let copied = false;
  const adoption = runtime
    .mergeGuestData(
      owner,
      nextOwner,
      { userId: nextOwner, token: 'fixture-session' },
      'account',
    )
    .then(() => {
      copied = true;
    });
  let copiedWhileClearing: boolean;
  let uploadsWhileClearing: number;
  try {
    await jest.advanceTimersByTimeAsync(0);
    copiedWhileClearing = copied;
    uploadsWhileClearing = jest.mocked(destination.transport.putCompletions)
      .mock.calls.length;
  } finally {
    releaseClear.resolve();
  }
  await acceptedClear;
  await adoption;
  expect(copiedWhileClearing).toBe(false);
  expect(uploadsWhileClearing).toBe(0);
  const next = await activate(nextOwner, 'cloud', 'account');
  await runtime.retireGuestData(owner);
  // Entries the first account's own delete-all removed never reach the next one.
  expect((await next.snapshotData()).attempts).toEqual([]);
  expect(destination.attempts.size).toBe(0);
});

it('deletes an earlier iCloud copy while sync is off and does not restore it when re-enabled', async () => {
  const { runtime, activate } = setup();
  const repository = await activate(owner, 'cloud', 'account');
  await repository.complete(input(), card);
  runtime.setEnvironment({ active: true, online: true });
  await repository.synchronize();
  expect(cloud.zone(`account:${owner}`).records.size).toBeGreaterThan(0);
  await cloud.transport.setEnabled(false);
  await runtime.deleteAllData();
  expect((await cloud.transport.status()).enabled).toBe(false);
  expect(
    [...cloud.zone(`account:${owner}`).records.values()].map(
      (record) => JSON.parse(record.value).kind,
    ),
  ).toEqual(['epoch']);
  await cloud.transport.setEnabled(true, async () => {});
  await repository.synchronize();
  expect((await repository.snapshotData()).attempts).toEqual([]);
});

it('keeps delete-all intent durable through failure, blocks stale delivery and retries only its own account', async () => {
  const { runtime, activate, storage } = setup();
  const repository = await activate(owner, 'cloud', 'account');
  await repository.complete(input(), card);
  await repository.submitReflection(uuid(1), uuid(2), {
    text: 'Delete target fixture',
  });
  runtime.setEnvironment({ active: true, online: true });
  await repository.synchronize();
  const target = servers.get(owner)!;
  jest
    .spyOn(target.transport, 'deleteData')
    .mockRejectedValueOnce(new ApiError('UNAVAILABLE'));
  await expect(runtime.deleteAllData()).rejects.toMatchObject({
    code: 'UNAVAILABLE',
  });
  const key = `justgo:v1:${owner}:delete-all-pending`;
  expect(storage.values.get(key)).toMatch(
    /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/,
  );
  expect(repository.store.getState().dataDeletionPending).toBe(true);
  await expect(repository.complete(input(2), card)).rejects.toMatchObject({
    code: 'UNAVAILABLE',
  });
  const before = (target.transport.putCompletions as jest.Mock).mock.calls
    .length;
  await repository.synchronize();
  expect(
    (target.transport.putCompletions as jest.Mock).mock.calls,
  ).toHaveLength(before);
  const other = await activate(otherOwner, 'cloud', 'account');
  await other.complete(input(3), card);
  await other.synchronize();
  expect(servers.get(otherOwner)?.attempts.size).toBe(1);
  await activate(owner, 'cloud', 'account');
  await runtime.deleteAllData();
  expect(storage.values.has(key)).toBe(false);
  expect(repository.store.getState().dataDeletionPending).toBe(false);
  expect((await repository.snapshotData()).attempts).toEqual([]);
  expect(target.attempts.size).toBe(0);
  expect(servers.get(otherOwner)?.attempts.size).toBe(1);
  expect(cloud.zone(`account:${otherOwner}`).records.size).toBeGreaterThan(0);
});

it('finishes a delete-all intent with one reset after guest adoption syncs another device deletion (issue #156)', async () => {
  const { runtime, activate, storage } = setup();
  const repository = await activate(owner, 'cloud', 'account');
  await repository.complete(input(), card);
  runtime.setEnvironment({ active: true, online: true });
  await repository.synchronize();
  const target = servers.get(owner)!;
  jest
    .spyOn(runtime.getICloudCoordinator()!, 'deletePreviouslySyncedData')
    .mockRejectedValueOnce(new ApiError('UNAVAILABLE'));
  await expect(runtime.deleteAllData()).rejects.toMatchObject({
    code: 'UNAVAILABLE',
  });
  const otherDevice = new AbortController().signal;
  await target.transport.deleteData(1, otherDevice);
  await target.transport.putCompletions(
    {
      expectedEpoch: 2,
      attempts: [completionAttemptSchema.strip().parse(attempt(7))],
    },
    otherDevice,
  );
  const guest = await activate(otherOwner, 'local', 'guest');
  await guest.complete(input(5), card);
  await runtime.mergeGuestData(otherOwner, owner, {
    userId: owner,
    token: 'fixture-session',
  });
  await activate(owner, 'cloud', 'account');
  runtime.setEnvironment({ active: true, online: true });
  await runtime.deleteAllData();
  expect(
    jest
      .mocked(target.transport.deleteData)
      .mock.calls.filter(([, signal]) => signal !== otherDevice)
      .map(([epoch]) => epoch),
  ).toEqual([0]);
  expect([...target.attempts.keys()].sort()).toEqual([uuid(5), uuid(7)]);
  expect(storage.values.has(`justgo:v1:${owner}:delete-all-pending`)).toBe(
    false,
  );
});

it('rehydrates a failed deletion intent and blocks new local writing before retry', async () => {
  const storage = new MemoryStorage();
  storage.values.set(`justgo:v1:${owner}:delete-all-pending`, 'true');
  const { activate } = setup(storage);
  const repository = await activate(owner, 'local', 'account');
  expect(repository.store.getState().dataDeletionPending).toBe(true);
  await expect(repository.complete(input(), card)).rejects.toMatchObject({
    code: 'UNAVAILABLE',
  });
  expect(cloud.transport.write).not.toHaveBeenCalled();
});

it('finishes permanent iCloud closure with account=null and retries temporary cleanup without reusing the erased repository', async () => {
  const { runtime, activate, storage } = setup();
  const repository = await activate(owner, 'cloud', 'account');
  await repository.complete(input(), card);
  await repository.submitReflection(uuid(1), uuid(2), {
    text: 'Account closure fixture',
  });
  runtime.setEnvironment({ active: true, online: true });
  await repository.synchronize();
  await activate(owner, 'local', 'account');
  await jest.advanceTimersByTimeAsync(0);
  storage.values.set(
    `justgo:v1:${otherOwner}:preserve`,
    'other account fixture',
  );
  jest
    .mocked(clearExportFiles)
    .mockRejectedValueOnce(new Error('Synthetic temporary cleanup failure'));
  await expect(runtime.deleteAccount(owner)).rejects.toThrow(
    'Synthetic temporary cleanup failure',
  );
  expect(runtime.getRepository()).toBeNull();
  expect(cloud.zone(`account:${owner}`).closed).toBe(true);
  expect(cloud.zone(`account:${owner}`).records.size).toBe(0);
  expect(cloud.transport.close).toHaveBeenCalledTimes(1);
  await expect(runtime.deleteAccount(owner)).resolves.toBeUndefined();
  expect(cloud.transport.close).toHaveBeenCalledTimes(1);
  expect(storage.values.get(`justgo:v1:${otherOwner}:preserve`)).toBe(
    'other account fixture',
  );
  expect(
    [...storage.values.keys()].some((key) =>
      key.startsWith(`justgo:v1:${owner}:`),
    ),
  ).toBe(false);
});
