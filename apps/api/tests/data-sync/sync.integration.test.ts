import { apiRequest } from '../request.js';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { sql } from 'drizzle-orm';
import { afterAll, describe, it, expect } from 'vitest';
import { z } from 'zod';
import type {
  CompletionAttempt,
  CompletionRestorePage,
  CompletionRestoreResponse,
  ManagedSessionResponse,
  JournalSyncVersion,
} from '@justgo/contracts';
import { createDatabase, poolOptions } from '../../src/db/client.js';
import { withOwner } from '../db/fixtures/owner.js';
import { readConfig } from '../../src/config.js';
import { localTestDatabaseUrl } from '../../scripts/local-test-database.js';
import {
  IdentityService,
  type IdentityOptions,
} from '../../src/identity/service.js';
import { buildApp } from '../../src/build-app.js';
import { createFreeAccess } from '../../src/access/free-access.js';
import { ApiError } from '../../src/http/api-error.js';
import { loggerOptions } from '../../src/http/diagnostics.js';
import type { VerifiedManagedIdentity } from '../../src/identity/managed-verifier.js';

const config = readConfig({ ...process.env, DATABASE_POOL_MAX: '3' });
for (const url of [config.DATABASE_URL, process.env.MIGRATION_DATABASE_URL])
  localTestDatabaseUrl(url);
const db = createDatabase(config),
  admin = new Pool(
    poolOptions(
      readConfig({
        ...process.env,
        DATABASE_URL: process.env.MIGRATION_DATABASE_URL!,
      }),
    ),
  );
const verified = new Map<string, VerifiedManagedIdentity>(),
  live = new Set<string>(),
  owners = new Set<string>();
const failedAuthDeletes = new Set<string>(),
  authDeleteCalls: string[] = [];
const rateKey = `managed-tests-${randomUUID()}`;
const identityOptions: IdentityOptions = {
  rateKey,
  managedAuthVerifier: async (token) => {
    const result = verified.get(token);
    if (!result) throw new ApiError('UNAUTHORIZED');
    return result;
  },
  managedLiveSessionReader: async (_tx, subject) => live.has(subject.sessionId),
  managedAuthDeletion: async (authUserId) => {
    authDeleteCalls.push(authUserId);
    if (failedAuthDeletes.delete(authUserId))
      throw new ApiError('UNAVAILABLE', 503);
    for (const [token, subject] of verified)
      if (subject.authUserId === authUserId) {
        verified.delete(token);
        live.delete(subject.sessionId);
      }
  },
};
const identity = new IdentityService(db.db, identityOptions);
const app = buildApp({
  identity,
  logger: loggerOptions('error'),
  checkDatabase: async () => {},
});
const request = (
  token: string,
  path: string,
  method: 'POST' | 'GET' | 'DELETE' | 'PATCH' = 'GET',
  payload?: object,
) =>
  apiRequest(app, {
    url: `/v1${path}`,
    method,
    headers: { authorization: `Bearer ${token}` },
    ...(payload ? { payload } : {}),
  });
function provider(authUserId: string = randomUUID(), guest = false) {
  const subject = {
    authUserId,
    sessionId: randomUUID(),
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    guest,
  };
  const token = `managed.${Buffer.from(randomUUID()).toString('base64url')}.proof`;
  verified.set(token, subject);
  live.add(subject.sessionId);
  return { token, subject };
}
async function signIn(
  authUserId?: string,
  legacySessionToken?: string,
  guest = false,
) {
  const p = provider(authUserId, guest),
    deviceId = randomUUID();
  const response = await request(p.token, '/auth/session', 'POST', {
    deviceId,
    ...(legacySessionToken ? { legacySessionToken } : {}),
  });
  expect(response.statusCode, response.body).toBe(200);
  const session = response.json<ManagedSessionResponse>();
  owners.add(session.userId);
  return { ...p, deviceId, session };
}
async function completion(
  extra: Partial<CompletionAttempt> = {},
): Promise<CompletionAttempt> {
  const row = (
    await admin.query<{
      challenge_id: string;
      venue_id: CompletionAttempt['venue'];
    }>(
      'select challenge_id,venue_id from justgo.venue_cards order by id limit 1',
    )
  ).rows[0]!;
  return {
    id: randomUUID(),
    challengeId: row.challenge_id,
    venue: row.venue_id,
    levelId: 'level-1',
    instruction: 'Frozen historical instruction',
    startedAt: '2026-09-19T02:55:00.000100Z',
    startTimeZone: 'America/Toronto',
    displayTimeZone: 'America/Toronto',
    activityDate: '2026-09-18',
    ...extra,
  };
}
const restore = (
  token: string,
  attempts: CompletionAttempt[],
  expectedEpoch = 0,
) =>
  request(token, '/completion-restores', 'POST', { expectedEpoch, attempts });
const version = (
  attemptId: string,
  extra: Partial<JournalSyncVersion> = {},
): JournalSyncVersion => ({
  versionId: randomUUID(),
  attemptId,
  parents: [],
  feelingScaleVersion: 1,
  reflection: {
    feeling: 'a_little_better',
    text: 'Synthetic journal content',
    revision: 1,
  },
  ...extra,
});
const save = (
  token: string,
  versions: JournalSyncVersion[],
  expectedEpoch = 0,
) => request(token, '/journal-sync', 'POST', { expectedEpoch, versions });
afterAll(async () => {
  try {
    await admin.query(
      'delete from justgo.identity_rate_buckets where key = any($1)',
      [
        [...owners].flatMap((owner) =>
          ['write', 'export'].map((lane) =>
            createHmac('sha256', rateKey)
              .update(`account-${lane}:${owner}`)
              .digest('hex'),
          ),
        ),
      ],
    );
    for (const owner of owners) {
      for (const table of [
        // Billing rows reference the user, and the runtime cannot delete them.
        'app_store_subscriptions',
        'journal_versions',
        'managed_auth_deletions',
        'attempt_patch_receipts',
        'attempts',
        'deleted_completion_ids',
        'managed_auth_sessions',
        'managed_auth_accounts',
        'device_transfers',
        'device_sessions',
        'recovery_credentials',
        'devices',
      ])
        await admin.query(`delete from justgo.${table} where user_id=$1`, [
          owner,
        ]);
      await admin.query('delete from justgo.users where id=$1', [owner]);
    }
  } finally {
    await Promise.all([db.pool.end(), admin.end()]);
  }
});

function limitedServer(database = db.db) {
  return buildApp({
    identity: new IdentityService(database, {
      ...identityOptions,
      activityWriteRateLimit: 2,
      accountExportRateLimit: 2,
    }),
    logger: false,
    checkDatabase: async () => {},
    uploadEligibilityReader: async () => 'eligible',
  });
}

describe('durable account activity budgets', () => {
  it('shares the write budget across API instances with a one-connection pool, isolates owners and preserves accepted retries', async () => {
    const single = createDatabase({ ...config, DATABASE_POOL_MAX: 1 });
    const first = limitedServer(single.db),
      second = limitedServer(single.db);
    try {
      const a = await signIn(),
        b = await signIn();
      const entry = await completion();
      const entries = Array.from({ length: 3 }, () => ({
        id: randomUUID(),
        challengeId: entry.challengeId,
        venue: entry.venue,
        startedAt: entry.startedAt,
        startTimeZone: entry.startTimeZone,
        expectedEpoch: 0,
      }));
      const post = (server: typeof first, token: string, input: object) =>
        apiRequest(server, {
          method: 'POST',
          url: '/v1/attempts',
          headers: { authorization: `Bearer ${token}` },
          payload: input,
        });
      const results = await Promise.all(
        entries.map((input, i) => post(i % 2 ? first : second, a.token, input)),
      );
      expect(results.map((response) => response.statusCode).sort()).toEqual([
        201, 201, 429,
      ]);
      const limited = results.find((response) => response.statusCode === 429)!;
      expect(limited.json().code).toBe('RATE_LIMITED');
      expect(Number(limited.headers['retry-after'])).toBeGreaterThanOrEqual(1);
      expect(Number(limited.headers['retry-after'])).toBeLessThanOrEqual(600);
      expect(limited.body).not.toContain(a.token);
      const accepted =
        entries[results.findIndex((response) => response.statusCode === 201)]!;
      expect((await post(second, a.token, accepted)).statusCode).toBe(200);
      expect(
        (await post(second, b.token, { ...entries[0], id: randomUUID() }))
          .statusCode,
      ).toBe(201);
      const key = createHmac('sha256', rateKey)
        .update(`account-write:${a.session.userId}`)
        .digest('hex');
      const count = await admin.query(
        'select count from justgo.identity_rate_buckets where key=$1',
        [key],
      );
      expect(count.rows[0].count).toBe(2);
      await admin.query(
        "update justgo.identity_rate_buckets set window_start=now()-interval '11 minutes' where key=$1",
        [key],
      );
      expect(
        (await post(first, a.token, { ...entries[0], id: randomUUID() }))
          .statusCode,
      ).toBe(201);
    } finally {
      await single.pool.end();
    }
  });

  it('counts one new-write batch, rolls back failed batches and keeps journal/restore replays available', async () => {
    const limited = limitedServer();
    const a = await signIn();
    const send = (path: string, input: object) =>
      apiRequest(limited, {
        method: 'POST',
        url: `/v1${path}`,
        headers: { authorization: `Bearer ${a.token}` },
        payload: input,
      });

    const one = await completion(),
      two = await completion();
    const invalid = {
      ...two,
      startedAt: '2099-01-01T12:00:00.000Z',
      activityDate: '2099-01-01',
    };
    const rejected = await send('/completion-restores', {
      expectedEpoch: 0,
      attempts: [one, invalid],
    });
    expect(rejected.statusCode).toBe(400);
    const restored = await send('/completion-restores', {
      expectedEpoch: 0,
      attempts: [one, two],
    });
    expect(restored.statusCode).toBe(200);
    expect(restored.json().added).toBe(2);
    const versions = [version(one.id), version(two.id)];
    const journal = await send('/journal-sync', {
      expectedEpoch: 0,
      versions,
    });
    expect(journal.statusCode).toBe(200);
    expect(journal.json().saved).toBe(2);
    expect(
      (
        await send('/journal-sync', {
          expectedEpoch: 0,
          versions: [version(one.id)],
        })
      ).statusCode,
    ).toBe(429);
    expect(
      (await send('/journal-sync', { expectedEpoch: 0, versions })).json(),
    ).toMatchObject({ saved: 0, identical: 2 });
    expect(
      (
        await send('/completion-restores', {
          expectedEpoch: 0,
          attempts: [one, two],
        })
      ).json(),
    ).toMatchObject({ added: 0, identical: 2 });
    expect(
      (
        await send('/completion-restores', {
          expectedEpoch: 0,
          attempts: [await completion()],
        })
      ).statusCode,
    ).toBe(429);
  });

  it('shares a separate export budget across history/journal pages and keeps deletion reachable', async () => {
    const limited = limitedServer();
    const a = await signIn();
    const get = (path: string) =>
      apiRequest(limited, {
        url: `/v1${path}`,
        headers: { authorization: `Bearer ${a.token}` },
      });

    expect((await get('/account/export')).statusCode).toBe(200);
    expect((await get('/completion-restores')).statusCode).toBe(200);
    expect((await get('/journal-sync')).statusCode).toBe(429);
    const key = createHmac('sha256', rateKey)
      .update(`account-export:${a.session.userId}`)
      .digest('hex');
    await admin.query(
      "update justgo.identity_rate_buckets set window_start=now()-interval '11 minutes' where key=$1",
      [key],
    );
    expect((await get('/journal-sync')).statusCode).toBe(200);
    expect((await get('/completion-restores')).statusCode).toBe(200);
    expect((await get('/account/export')).statusCode).toBe(429);
    const deleted = await apiRequest(limited, {
      method: 'DELETE',
      url: '/v1/data',
      headers: { authorization: `Bearer ${a.token}` },
      payload: { expectedEpoch: 0 },
    });
    expect(deleted.statusCode).toBe(200);
  });
});
describe('managed authentication and guest boundary', () => {
  it('answers an account session in the strict shape TestFlight builds 8 to 10 parse', async () => {
    // Compatibility pin: builds 8 to 10 parse managed sessions with this
    // strict schema, copied from main before guest accounts. Delete it once
    // no such build remains.
    const buildTenSessionSchema = z
      .object({
        userId: z.uuid(),
        deviceId: z.uuid(),
        sessionId: z.uuid(),
        expiresAt: z.iso.datetime(),
        authUserId: z.uuid(),
        dataEpoch: z.number().int().nonnegative(),
      })
      .strict();
    const { token, subject } = provider();
    const exchange = await request(token, '/auth/session', 'POST', {
      deviceId: randomUUID(),
    });
    const current = await request(token, '/auth/session');
    for (const response of [exchange, current]) {
      expect(response.statusCode, response.body).toBe(200);
      const parsed = buildTenSessionSchema.safeParse(response.json());
      expect(parsed.error).toBeUndefined();
      owners.add(parsed.data!.userId);
      expect(parsed.data?.authUserId).toBe(subject.authUserId);
    }
  });

  it('maps only verified Auth subjects and replays the exact owner/session/device', async () => {
    const a = await signIn();
    const replay = await request(a.token, '/auth/session', 'POST', {
      deviceId: a.deviceId,
    });
    expect(replay.json()).toEqual(a.session);
    expect((await request(a.token, '/auth/session')).json()).toEqual(a.session);
    expect(
      (
        await request(a.token, '/auth/session', 'POST', {
          deviceId: randomUUID(),
        })
      ).statusCode,
    ).toBe(409);
    expect(
      (
        await request(a.token, '/auth/session', 'POST', {
          deviceId: a.deviceId,
          userId: randomUUID(),
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await request('forged.jwt.signature', '/auth/session', 'POST', {
          deviceId: randomUUID(),
        })
      ).statusCode,
    ).toBe(401);
    const second = await signIn(a.subject.authUserId);
    expect(second.session.userId).toBe(a.session.userId);
    expect((await signIn()).session.userId).not.toBe(a.session.userId);
  });
  it('links legacy history only with an active owner proof and rejects claiming a second owner', async () => {
    const proof = {
      deviceId: randomUUID(),
      sessionId: randomUUID(),
      sessionToken: randomBytes(32).toString('hex'),
      credential: randomBytes(32).toString('hex'),
    };
    const legacy = await identity.bootstrap(proof);
    owners.add(legacy.userId);
    const linked = await signIn(undefined, proof.sessionToken);
    expect(linked.session.userId).toBe(legacy.userId);
    expect(
      (
        await request(linked.token, '/auth/session', 'POST', {
          deviceId: linked.deviceId,
          legacySessionToken: proof.sessionToken,
        })
      ).json(),
    ).toEqual(linked.session);
    expect(
      (await request(proof.sessionToken, '/completion-restores')).statusCode,
    ).toBe(401);
    const other = await signIn();
    const liveProof = {
      ...proof,
      deviceId: randomUUID(),
      sessionId: randomUUID(),
      sessionToken: randomBytes(32).toString('hex'),
      credential: randomBytes(32).toString('hex'),
    };
    owners.add((await identity.bootstrap(liveProof)).userId);
    expect(
      (
        await request(other.token, '/auth/session', 'POST', {
          deviceId: other.deviceId,
          legacySessionToken: liveProof.sessionToken,
        })
      ).statusCode,
    ).toBe(409);
    expect(
      (
        await request(other.token, '/auth/session', 'POST', {
          deviceId: other.deviceId,
          legacySessionToken: proof.sessionToken,
        })
      ).statusCode,
    ).toBe(401);
    const fresh = provider();
    expect(
      (
        await request(fresh.token, '/auth/session', 'POST', {
          deviceId: randomUUID(),
          legacySessionToken: 'f'.repeat(64),
        })
      ).statusCode,
    ).toBe(401);
    expect(
      (
        await admin.query(
          'select user_id from justgo.managed_auth_accounts where auth_user_id=$1',
          [fresh.subject.authUserId],
        )
      ).rows,
    ).toHaveLength(0);
  });
  it('rechecks live provider sessions and immediate app revocation', async () => {
    const a = await signIn(),
      otherDevice = await signIn(a.subject.authUserId),
      b = await signIn();
    live.delete(a.subject.sessionId);
    expect((await request(a.token, '/completion-restores')).statusCode).toBe(
      401,
    );
    live.add(a.subject.sessionId);
    expect(
      (await request(a.token, '/auth/logout', 'POST', { scope: 'session' }))
        .statusCode,
    ).toBe(200);
    expect((await request(a.token, '/auth/session')).statusCode).toBe(401);
    expect(
      (
        await request(a.token, '/auth/session', 'POST', {
          deviceId: a.deviceId,
        })
      ).statusCode,
    ).toBe(401);
    expect((await request(otherDevice.token, '/auth/session')).statusCode).toBe(
      200,
    );
    expect(
      (
        await request(otherDevice.token, '/auth/logout', 'POST', {
          scope: 'all',
        })
      ).statusCode,
    ).toBe(200);
    expect((await request(otherDevice.token, '/auth/session')).statusCode).toBe(
      401,
    );
    expect((await request(b.token, '/auth/session')).statusCode).toBe(200);
  });
  it('exposes guest catalog only under explicit trusted admission and creates no account', async () => {
    const before = (
      await admin.query<{ count: string }>('select count(*) from justgo.users')
    ).rows[0]!.count;
    expect((await apiRequest(app, '/v1/guest/access')).json().status).toBe(
      'unpaid',
    );
    expect((await apiRequest(app, '/v1/guest/challenges')).statusCode).toBe(
      403,
    );
    const guest = buildApp({
      identity,
      logger: false,
      checkDatabase: async () => {},
      ...createFreeAccess(),
    });

    expect((await apiRequest(guest, '/v1/guest/access')).json().status).toBe(
      'verified',
    );
    expect(
      (await apiRequest(guest, '/v1/guest/challenges')).json().cards,
    ).toHaveLength(121);

    expect(
      (
        await admin.query<{ count: string }>(
          'select count(*) from justgo.users',
        )
      ).rows[0]!.count,
    ).toBe(before);
    expect(
      (
        await apiRequest(app, {
          method: 'POST',
          url: '/v1/journal-sync',
          payload: { expectedEpoch: 0, versions: [version(randomUUID())] },
        })
      ).statusCode,
    ).toBe(401);
  });
  it('retires new legacy bootstrap, transfers and key/code controls while preserving existing-proof recovery, renewal, renewal replay and deletion replay', async () => {
    const managed = buildApp({
      identity,
      legacyIdentityEnabled: false,
      logger: false,
      checkDatabase: async () => {},
    });
    const proof = {
      deviceId: randomUUID(),
      sessionId: randomUUID(),
      sessionToken: randomBytes(32).toString('hex'),
      credential: randomBytes(32).toString('hex'),
    };
    const { userId } = await identity.bootstrap(proof);
    owners.add(userId);

    expect(
      (
        await apiRequest(managed, {
          url: '/v1/sessions/current',
          headers: { authorization: `Bearer ${proof.sessionToken}` },
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await apiRequest(managed, {
          url: '/v1/sessions',
          method: 'POST',
          payload: { ...proof, kind: 'recovery' },
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await apiRequest(managed, {
          url: '/v1/sessions',
          method: 'POST',
          payload: { ...proof, kind: 'bootstrap' },
        })
      ).statusCode,
    ).toBe(410);
    for (const path of ['/v1/credentials', '/v1/devices'])
      expect((await apiRequest(managed, { url: path })).statusCode).toBe(404);
    expect(
      (
        await apiRequest(managed, {
          url: '/v1/transfers',
          method: 'POST',
          payload: {},
        })
      ).statusCode,
    ).toBe(404);

    const renewed = {
      sessionId: randomUUID(),
      sessionToken: randomBytes(32).toString('hex'),
    };
    const renewal = await apiRequest(managed, {
      url: '/v1/sessions',
      method: 'POST',
      headers: { authorization: `Bearer ${proof.sessionToken}` },
      payload: { ...renewed, kind: 'renewal' },
    });
    expect(renewal.statusCode, renewal.body).toBe(200);
    expect(renewal.json()).toMatchObject({
      userId,
      sessionId: renewed.sessionId,
    });
    const renewalReplay = await apiRequest(managed, {
      url: '/v1/sessions',
      method: 'POST',
      headers: { authorization: `Bearer ${proof.sessionToken}` },
      payload: { ...renewed, kind: 'renewal' },
    });
    expect(renewalReplay.statusCode, renewalReplay.body).toBe(200);
    expect(renewalReplay.json()).toEqual(renewal.json());
    const deleteLegacyAccount = () =>
      apiRequest(managed, {
        url: '/v1/account',
        method: 'DELETE',
        headers: { authorization: `Bearer ${renewed.sessionToken}` },
        payload: { confirmation: 'delete-account' },
      });
    const deletion = await deleteLegacyAccount();
    expect(deletion.statusCode, deletion.body).toBe(200);
    expect(deletion.json().userId).toBe(userId);
    expect(
      (
        await apiRequest(managed, {
          url: '/v1/sessions/current',
          headers: { authorization: `Bearer ${renewed.sessionToken}` },
        })
      ).statusCode,
    ).toBe(401);
    const replay = await deleteLegacyAccount();
    expect(replay.statusCode, replay.body).toBe(200);
    expect(replay.json()).toEqual(deletion.json());

    const legacyOnly = new IdentityService(db.db, {
      rateKey: `no-managed-${randomUUID()}`,
    });
    await expect(
      legacyOnly.withSession('unknown.jwt.signature', async () => true),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(
      legacyOnly.withAccountDeletion('unknown.jwt.signature', async () => true),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(() =>
      legacyOnly.exchangeManaged('unknown.jwt.signature', {
        deviceId: randomUUID(),
      }),
    ).toThrow('UNAVAILABLE');
  });
});
describe('guest accounts', () => {
  const guestIn = (authUserId?: string) => signIn(authUserId, undefined, true);
  const mapping = async (authUserId: string) =>
    (
      await admin.query<{ user_id: string; guest: boolean }>(
        'select user_id,guest from justgo.managed_auth_accounts where auth_user_id=$1',
        [authUserId],
      )
    ).rows;

  it('makes a guest account at exchange and says so in the session', async () => {
    const g = await guestIn();
    expect(g.session.guest).toBe(true);
    expect(await mapping(g.subject.authUserId)).toEqual([
      { user_id: g.session.userId, guest: true },
    ]);
    expect(
      (
        await admin.query('select data_epoch from justgo.users where id=$1', [
          g.session.userId,
        ])
      ).rows,
    ).toEqual([{ data_epoch: 0 }]);
    expect((await request(g.token, '/auth/session')).json()).toEqual(g.session);
    const account = await signIn();
    expect(account.session).not.toHaveProperty('guest');
    expect((await mapping(account.subject.authUserId))[0]?.guest).toBe(false);
  });

  it('refuses every owner route to a guest with 403 and writes nothing', async () => {
    const g = await guestIn();
    const entry = await completion();
    const routes = [
      ['/completion-restores', 'POST', { expectedEpoch: 0, attempts: [entry] }],
      ['/completion-restores', 'GET'],
      [
        '/journal-sync',
        'POST',
        { expectedEpoch: 0, versions: [version(entry.id, { context: entry })] },
      ],
      ['/journal-sync', 'GET'],
      ['/data', 'DELETE', { expectedEpoch: 0 }],
      ['/account/export', 'GET'],
      [`/attempts?date=${entry.activityDate}&limit=1`, 'GET'],
      [
        '/attempts',
        'POST',
        {
          id: entry.id,
          challengeId: entry.challengeId,
          venue: entry.venue,
          startedAt: entry.startedAt,
          startTimeZone: entry.startTimeZone,
          expectedEpoch: 0,
        },
      ],
      ['/progress/summary?timeZone=UTC', 'GET'],
      ['/progress/calendar?month=2026-09', 'GET'],
      ['/sessions/current', 'GET'],
    ] as const;
    for (const [path, method, payload] of routes) {
      const response = await request(
        g.token,
        path,
        method,
        payload as object | undefined,
      );
      expect([path, method, response.statusCode], response.body).toEqual([
        path,
        method,
        403,
      ]);
      expect(response.json()).toMatchObject({ code: 'SIGN_IN_REQUIRED' });
    }
    const written = await admin.query<{ rows: number }>(
      `select (select count(*) from justgo.attempts where user_id=$1)
        + (select count(*) from justgo.journal_versions where user_id=$1)
        + (select count(*) from justgo.attempt_patch_receipts where user_id=$1)
        + (select count(*) from justgo.deleted_completion_ids where user_id=$1)
        + (select count(*) from justgo.identity_rate_buckets where key = any($2))
        + (select count(*) from justgo.users where id=$1 and (data_epoch<>0 or data_deleted_at is not null)) as rows`,
      [
        g.session.userId,
        ['write', 'export'].map((lane) =>
          createHmac('sha256', rateKey)
            .update(`account-${lane}:${g.session.userId}`)
            .digest('hex'),
        ),
      ],
    );
    expect(Number(written.rows[0]?.rows)).toBe(0);
    // The routes a guest keeps still answer.
    const granted = buildApp({
      identity,
      logger: false,
      checkDatabase: async () => {},
      ...createFreeAccess(),
    });
    for (const path of ['/v1/access', '/v1/challenges'])
      expect(
        (
          await apiRequest(granted, {
            url: path,
            headers: { authorization: `Bearer ${g.token}` },
          })
        ).statusCode,
      ).toBe(200);
    expect(
      (await request(g.token, '/auth/logout', 'POST', { scope: 'session' }))
        .statusCode,
    ).toBe(200);
  });

  it('keeps the account when the guest links a provider, and never makes it a guest again', async () => {
    const g = await guestIn();
    const linked = await signIn(g.subject.authUserId);
    expect(linked.session.userId).toBe(g.session.userId);
    expect(linked.session).not.toHaveProperty('guest');
    expect(await mapping(g.subject.authUserId)).toEqual([
      { user_id: g.session.userId, guest: false },
    ]);
    // The linked account reaches the owner routes.
    expect(
      (await request(linked.token, '/completion-restores')).statusCode,
    ).toBe(200);
    // A guest bearer for the same Auth user is refused, at exchange and after.
    const stale = provider(g.subject.authUserId, true);
    expect(
      (
        await request(stale.token, '/auth/session', 'POST', {
          deviceId: randomUUID(),
        })
      ).statusCode,
    ).toBe(401);
    expect((await request(g.token, '/access')).statusCode).toBe(401);
    expect((await mapping(g.subject.authUserId))[0]?.guest).toBe(false);
  });

  it('refuses a guest that brings a legacy session, and keeps both sides untouched', async () => {
    const response = await request(
      provider(undefined, true).token,
      '/auth/session',
      'POST',
      { deviceId: randomUUID(), legacySessionToken: 'a'.repeat(64) },
    );
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ code: 'CONFLICT' });
  });

  it('deletes a guest account and keeps its mapping a guest', async () => {
    const g = await guestIn();
    const deleted = await request(g.token, '/account', 'DELETE', {
      confirmation: 'delete-account',
    });
    expect(deleted.statusCode, deleted.body).toBe(200);
    expect(
      (
        await admin.query(
          'select u.deleted_at is not null as deleted, d.auth_user_id from justgo.users u join justgo.managed_auth_deletions d on d.user_id=u.id where u.id=$1',
          [g.session.userId],
        )
      ).rows,
    ).toEqual([{ deleted: true, auth_user_id: g.subject.authUserId }]);
    expect(await mapping(g.subject.authUserId)).toEqual([
      { user_id: g.session.userId, guest: true },
    ]);
  });
});

describe('stable completion restoration', () => {
  it('preserves full context and legacy completion dates without entitlement or private fields', async () => {
    const a = await signIn(),
      modern = await completion(),
      legacy = await completion({
        startTimeZone: null,
        displayTimeZone: 'UTC',
        activityDate: '2026-09-20',
      });
    const response = await restore(a.token, [modern, legacy]);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toEqual({
      dataEpoch: 0,
      attempts: [modern, legacy],
      added: 2,
      identical: 0,
    });
    expect((await restore(a.token, [modern, legacy])).json()).toEqual({
      dataEpoch: 0,
      attempts: [modern, legacy],
      added: 0,
      identical: 2,
    });
    const first = (
      await request(a.token, '/completion-restores?limit=1')
    ).json<CompletionRestorePage>();
    expect(first.attempts).toHaveLength(1);
    expect(first.nextCursor).toBe(first.attempts[0]?.id);
    const last = (
      await request(
        a.token,
        `/completion-restores?limit=1&cursor=${first.nextCursor}`,
      )
    ).json();
    expect(last.attempts).toHaveLength(1);
    expect(last.nextCursor).toBeNull();
    const rows = await admin.query(
      'select reflection_feeling,reflection_text,reflection_revision from justgo.attempts where user_id=$1',
      [a.session.userId],
    );
    expect(rows.rows).toEqual(
      Array.from({ length: 2 }, () => ({
        reflection_feeling: null,
        reflection_text: null,
        reflection_revision: 0,
      })),
    );
  });
  it('serializes concurrent replay, isolates IDs by owner, rejects changed contexts and rolls back invalid batches', async () => {
    const a = await signIn(),
      b = await signIn(),
      entry = await completion();
    const results = await Promise.all([
      restore(a.token, [entry]),
      restore(a.token, [entry]),
    ]);
    expect(results.map((result) => result.json().added).sort()).toEqual([0, 1]);
    expect((await restore(b.token, [entry])).json().added).toBe(1);
    for (const changed of [
      { instruction: 'Changed context' },
      { startedAt: '2026-09-19T02:55:00.000101Z' },
      { startTimeZone: null },
    ])
      expect(
        (await restore(a.token, [{ ...entry, ...changed }])).statusCode,
      ).toBe(409);
    const valid = await completion(),
      future = await completion({
        startedAt: '2099-01-01T12:00:00.000Z',
        activityDate: '2099-01-01',
      });
    expect((await restore(a.token, [valid, future])).statusCode).toBe(400);
    expect(
      (
        await admin.query(
          'select id from justgo.attempts where user_id=$1 and id=$2',
          [a.session.userId, valid.id],
        )
      ).rows,
    ).toHaveLength(0);
    expect((await restore(a.token, [entry, entry])).statusCode).toBe(400);
    expect(
      (
        await restore(a.token, [
          await completion({
            startedAt: new Date(Date.now() + 600000).toISOString(),
          }),
        ])
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await restore(a.token, [
          await completion({ activityDate: '2026-09-17' }),
        ])
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await request(a.token, '/completion-restores', 'POST', {
          expectedEpoch: 0,
          attempts: [{ ...entry, reflection: { text: 'private' } }],
        })
      ).statusCode,
    ).toBe(400);
  });
});
describe('logged approaches with no opener', () => {
  it('saves an approach with no opener or an opener the server catalog lacks, and still rejects a bad venue, time or length', async () => {
    const a = await signIn();
    const logged = await completion({
      instruction: 'Asked about the book she was reading',
    });
    delete logged.challengeId;
    const bundled = await completion({ challengeId: 'bundled-only-opener' });
    const saved = await restore(a.token, [logged, bundled]);
    expect(saved.statusCode).toBe(200);
    expect(saved.json<CompletionRestoreResponse>().attempts).toEqual([
      logged,
      bundled,
    ]);
    const rows = await admin.query(
      'select id,challenge_id,instruction_snapshot from justgo.attempts where user_id=$1 order by challenge_id nulls first',
      [a.session.userId],
    );
    expect(rows.rows).toEqual([
      {
        id: logged.id,
        challenge_id: null,
        instruction_snapshot: logged.instruction,
      },
      {
        id: bundled.id,
        challenge_id: 'bundled-only-opener',
        instruction_snapshot: bundled.instruction,
      },
    ]);
    expect((await restore(a.token, [logged])).json().identical).toBe(1);
    expect(
      (await restore(a.token, [{ ...logged, instruction: 'Other words' }]))
        .statusCode,
    ).toBe(409);
    expect(
      (await restore(a.token, [{ ...logged, challengeId: 'added-later' }]))
        .statusCode,
    ).toBe(409);
    const page = (
      await request(a.token, '/completion-restores')
    ).json<CompletionRestorePage>();
    expect(page.attempts).toContainEqual(logged);
    expect(
      page.attempts.find((row) => row.id === logged.id),
    ).not.toHaveProperty('challengeId');

    const fresh = { ...logged, id: randomUUID() };
    const freshBundled = { ...bundled, id: randomUUID() };
    const journal = await save(a.token, [
      version(fresh.id, { context: fresh }),
      version(freshBundled.id, { context: freshBundled }),
    ]);
    expect(journal.statusCode).toBe(200);
    expect(journal.json().saved).toBe(2);

    for (const bad of [
      { venue: 'moon' },
      { startedAt: '2099-01-01T12:00:00.000Z', activityDate: '2099-01-01' },
      { activityDate: '2026-09-17' },
      { instruction: '   ' },
      { instruction: 'x'.repeat(10001) },
    ])
      expect(
        (
          await request(a.token, '/completion-restores', 'POST', {
            expectedEpoch: 0,
            attempts: [{ ...logged, id: randomUUID(), ...bad }],
          })
        ).statusCode,
      ).toBe(400);
    const blank = { ...logged, id: randomUUID(), instruction: ' ' };
    expect(
      (await save(a.token, [version(blank.id, { context: blank })])).statusCode,
    ).toBe(400);
    await expect(
      admin.query(
        `insert into justgo.attempts(user_id,id,venue_id,level_id,started_at,activity_date,start_time_zone,instruction_snapshot) values ($1,$2,'gym','level-1',now(),'2026-09-18','UTC',' ')`,
        [a.session.userId, randomUUID()],
      ),
    ).rejects.toThrow(/attempt_logged_approach_instruction/);
  });
});
describe('signed-in immutable journal versions and deletion', () => {
  it('retains concurrent writing and exact retries without overwrites or cross-owner reads', async () => {
    const a = await signIn(),
      b = await signIn(),
      entry = await completion();
    await restore(a.token, [entry]);
    const first = version(entry.id),
      left = version(entry.id, {
        parents: [first.versionId],
        reflection: { feeling: null, text: 'Left writing', revision: 2 },
      }),
      right = version(entry.id, {
        parents: [first.versionId],
        reflection: { feeling: null, text: 'Right writing', revision: 2 },
      });
    expect((await save(a.token, [first])).json().saved).toBe(1);
    await admin.query(
      'update justgo.journal_versions set context=null where user_id=$1 and version_id=$2',
      [a.session.userId, first.versionId],
    );
    expect(
      (
        await save(a.token, [
          {
            ...first,
            context: {
              ...entry,
              startedAt: entry.startedAt.replace('.000100Z', '.0001Z'),
            },
          },
        ])
      ).json().identical,
    ).toBe(1);
    expect((await save(a.token, [left, right])).json()).toMatchObject({
      dataEpoch: 0,
      versions: [left, right],
      saved: 2,
      identical: 0,
    });
    expect((await save(a.token, [left, right])).json().identical).toBe(2);
    expect(
      (
        await save(a.token, [
          { ...left, reflection: { ...left.reflection, text: 'Overwrite' } },
        ])
      ).statusCode,
    ).toBe(409);
    const response = (await request(a.token, '/journal-sync')).json();
    expect(response.versions).toHaveLength(3);
    expect((await request(b.token, '/journal-sync')).json().versions).toEqual(
      [],
    );
    expect((await save(b.token, [left])).statusCode).toBe(400);
    const good = version(entry.id),
      invalid = version(entry.id, { parents: [randomUUID()] });
    expect((await save(a.token, [good, invalid])).statusCode).toBe(400);
    expect(
      (await request(a.token, '/journal-sync')).json().versions,
    ).toHaveLength(3);
    const legacyProof = {
      deviceId: randomUUID(),
      sessionId: randomUUID(),
      sessionToken: randomBytes(32).toString('hex'),
      credential: randomBytes(32).toString('hex'),
    };
    owners.add((await identity.bootstrap(legacyProof)).userId);
    expect((await save(legacyProof.sessionToken, [first])).statusCode).toBe(
      401,
    );
    expect(
      (
        await request(a.token, `/attempts/${entry.id}`, 'PATCH', {
          reflection: { text: 'retired' },
        })
      ).statusCode,
    ).toBe(410);
  });
  it('clears account data, advances epochs, tombstones IDs and safely replays a lost deletion response', async () => {
    const a = await signIn(),
      otherDevice = await signIn(a.subject.authUserId),
      entry = await completion();
    await restore(a.token, [entry]);
    await save(a.token, [version(entry.id)]);
    const deleted = await request(a.token, '/data', 'DELETE', {
      expectedEpoch: 0,
    });
    expect(deleted.statusCode, deleted.body).toBe(200);
    expect(deleted.json().dataEpoch).toBe(1);
    expect((await request(a.token, '/auth/session')).json().dataEpoch).toBe(1);
    expect((await request(a.token, '/journal-sync')).json().versions).toEqual(
      [],
    );
    expect(
      (await request(a.token, '/completion-restores')).json().attempts,
    ).toEqual([]);
    expect((await restore(otherDevice.token, [entry])).json().code).toBe(
      'DATA_EPOCH_CHANGED',
    );
    expect((await restore(otherDevice.token, [entry], 1)).json().code).toBe(
      'DATA_DELETED',
    );
    expect(
      (
        await request(otherDevice.token, '/attempts', 'POST', {
          id: entry.id,
          challengeId: entry.challengeId,
          venue: entry.venue,
          startedAt: entry.startedAt,
          startTimeZone: 'America/Toronto',
        })
      ).json().code,
    ).toBe('DATA_EPOCH_CHANGED');
    const fresh = await completion();
    expect((await restore(a.token, [fresh], 1)).json().added).toBe(1);
    expect(
      (await request(a.token, '/data', 'DELETE', { expectedEpoch: 0 })).json(),
    ).toEqual(deleted.json());
    expect(
      (await request(a.token, '/completion-restores')).json().attempts,
    ).toHaveLength(1);
    expect(
      (
        await request(otherDevice.token, '/completion-restores', 'POST', {
          expectedEpoch: 0,
          restoreDeleted: true,
          attempts: [entry],
        })
      ).json().code,
    ).toBe('DATA_EPOCH_CHANGED');
    expect(
      (
        await request(a.token, '/completion-restores', 'POST', {
          expectedEpoch: 1,
          restoreDeleted: true,
          attempts: [entry],
        })
      ).json().added,
    ).toBe(1);
    expect((await restore(a.token, [entry], 1)).json().identical).toBe(1);
    expect((await save(a.token, [version(entry.id)], 1)).json().saved).toBe(1);
    expect(
      (
        await admin.query('select deleted_at from justgo.users where id=$1', [
          a.session.userId,
        ])
      ).rows[0]!.deleted_at,
    ).toBeNull();
  });
  it('keeps the account signed in on its other devices through delete-all', async () => {
    const credential = randomBytes(32).toString('hex');
    const proposal = () => ({
      deviceId: randomUUID(),
      sessionId: randomUUID(),
      sessionToken: randomBytes(32).toString('hex'),
      credential,
    });
    const first = proposal(),
      second = proposal();
    const { userId } = await identity.bootstrap(first);
    owners.add(userId);
    expect((await identity.bootstrap(second)).userId).toBe(userId);
    const deleted = await request(first.sessionToken, '/data', 'DELETE', {
      expectedEpoch: 0,
    });
    expect(deleted.statusCode, deleted.body).toBe(200);
    const other = await request(second.sessionToken, '/sessions/current');
    expect(other.statusCode, other.body).toBe(200);
  });
  it.each([
    ['free access', false],
    ['a verified subscription', true],
  ])(
    'keeps %s for reads and uploads through delete-all',
    async (_name, paid) => {
      const a = await signIn();
      const expiresAt = new Date(Date.now() + 3_600_000).toISOString();
      if (paid)
        await admin.query(
          `insert into justgo.app_store_subscriptions(original_transaction_id,user_id,product_id,environment,expires_at,latest_transaction_id) values ($1,$2,'justgo.annual','Sandbox',$3,$1)`,
          [
            String(6_000_000_000_000_000 + Math.floor(Math.random() * 1e12)),
            a.session.userId,
            expiresAt,
          ],
        );
      const granted = buildApp({
        identity,
        logger: false,
        checkDatabase: async () => {},
        ...createFreeAccess(),
        ...(paid
          ? { billing: () => Promise.reject(new Error('Apple is not called')) }
          : {}),
      });
      const access = () =>
        apiRequest(granted, {
          url: '/v1/access',
          headers: { authorization: `Bearer ${a.token}` },
        });
      const verifiedAccess = paid
        ? {
            status: 'verified',
            source: 'subscription',
            productId: 'justgo.annual',
            checkedAt: expect.any(String),
            expiresAt,
            trial: false,
          }
        : {
            status: 'verified',
            source: 'free_beta',
            checkedAt: expect.any(String),
            expiresAt: expect.any(String),
          };
      expect((await access()).json()).toEqual(verifiedAccess);
      expect((await restore(a.token, [await completion()])).json().added).toBe(
        1,
      );
      const deleted = await request(a.token, '/data', 'DELETE', {
        expectedEpoch: 0,
      });
      expect(deleted.statusCode, deleted.body).toBe(200);
      const after = await access();
      expect(after.statusCode, after.body).toBe(200);
      expect(after.json()).toEqual(verifiedAccess);
      const entry = await completion({ startedAt: new Date().toISOString() });
      const upload = await apiRequest(granted, {
        method: 'POST',
        url: '/v1/attempts',
        headers: { authorization: `Bearer ${a.token}` },
        payload: {
          id: entry.id,
          challengeId: entry.challengeId,
          venue: entry.venue,
          startedAt: entry.startedAt,
          startTimeZone: entry.startTimeZone,
          expectedEpoch: 1,
        },
      });
      expect(upload.statusCode, upload.body).toBe(201);
    },
  );
  it('rejects any write that lowers a data epoch, from the API role or a migration, and keeps advancing it', async () => {
    const a = await signIn(),
      owner = a.session.userId;
    expect(
      (await request(a.token, '/data', 'DELETE', { expectedEpoch: 0 })).json()
        .dataEpoch,
    ).toBe(1);
    await expect(
      withOwner(db.db, owner, (tx) =>
        tx.execute(sql`update justgo.users set data_epoch=0 where id=${owner}`),
      ),
    ).rejects.toMatchObject({ cause: { code: '23514' } });
    await expect(
      admin.query('update justgo.users set data_epoch=0 where id=$1', [owner]),
    ).rejects.toMatchObject({ code: '23514' });
    await withOwner(db.db, owner, (tx) =>
      tx.execute(
        sql`update justgo.users set data_epoch=data_epoch where id=${owner}`,
      ),
    );
    expect((await request(a.token, '/auth/session')).json().dataEpoch).toBe(1);
    expect(
      (await request(a.token, '/data', 'DELETE', { expectedEpoch: 1 })).json()
        .dataEpoch,
    ).toBe(2);
  });
  it('rejects a user id change that would let a childless account return at data epoch 0 (#220), from the API role or a migration', async () => {
    const old = randomUUID(),
      next = randomUUID();
    owners.add(old);
    await withOwner(db.db, old, (tx) =>
      tx.execute(
        sql`insert into justgo.users (id,data_epoch) values (${old},3)`,
      ),
    );
    await expect(
      withOwner(db.db, old, (tx) =>
        tx.execute(
          sql`update justgo.users set id=set_config('app.user_id',${next},true)::uuid where id=${old}`,
        ),
      ),
    ).rejects.toMatchObject({ cause: { code: '23514' } });
    await expect(
      admin.query('update justgo.users set id=$2 where id=$1', [old, next]),
    ).rejects.toMatchObject({ code: '23514' });
    expect(
      (
        await admin.query(
          'select id,data_epoch from justgo.users where id = any($1)',
          [[old, next]],
        )
      ).rows,
    ).toEqual([{ id: old, data_epoch: 3 }]);
  });
  it('synchronizes journal-only historical writing without fabricating completion counts, including explicit restore after deletion', async () => {
    const a = await signIn(),
      context = await completion(),
      orphan = version(context.id, { context });
    expect((await save(a.token, [orphan])).statusCode).toBe(200);
    expect(
      (await request(a.token, '/completion-restores')).json().attempts,
    ).toEqual([]);
    expect((await request(a.token, '/journal-sync')).json().versions).toEqual([
      orphan,
    ]);
    const next = version(context.id, {
      parents: [orphan.versionId],
      context: { ...context, instruction: 'Earlier wording' },
      reflection: {
        feeling: null,
        text: 'Edited historical writing',
        revision: 2,
      },
    });
    expect((await save(a.token, [next])).json().saved).toBe(1);
    expect(
      (
        await save(a.token, [
          version(context.id, {
            context: { ...context, activityDate: '2026-09-17' },
          }),
        ])
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await save(a.token, [
          version(context.id, {
            context: {
              ...context,
              venue: context.venue === 'park' ? 'gym' : 'park',
            },
          }),
        ])
      ).statusCode,
    ).toBe(409);
    const noContext = version(randomUUID());
    expect((await save(a.token, [noContext])).statusCode).toBe(400);
    const deleted = await request(a.token, '/data', 'DELETE', {
      expectedEpoch: 0,
    });
    expect(deleted.json().dataEpoch).toBe(1);
    expect((await save(a.token, [orphan], 1)).json().code).toBe('DATA_DELETED');
    expect(
      (
        await request(a.token, '/journal-sync', 'POST', {
          expectedEpoch: 0,
          restoreDeleted: true,
          versions: [orphan],
        })
      ).json().code,
    ).toBe('DATA_EPOCH_CHANGED');
    expect(
      (
        await request(a.token, '/journal-sync', 'POST', {
          expectedEpoch: 1,
          restoreDeleted: true,
          versions: [orphan],
        })
      ).json().saved,
    ).toBe(1);
    expect((await save(a.token, [next], 1)).json().saved).toBe(1);
    expect((await restore(a.token, [context], 1)).json().code).toBe(
      'DATA_DELETED',
    );
    expect(
      (await request(a.token, '/completion-restores')).json().attempts,
    ).toEqual([]);
    expect(
      (await request(a.token, '/journal-sync')).json().versions,
    ).toHaveLength(2);
  });
  it('keeps managed account deletion replayable under the original proof and prevents resurrection', async () => {
    const a = await signIn(),
      second = await signIn(a.subject.authUserId),
      entry = await completion();
    await restore(a.token, [entry]);
    await save(a.token, [version(entry.id)]);
    const [deleted, concurrent] = await Promise.all([
      request(a.token, '/account', 'DELETE', {
        confirmation: 'delete-account',
      }),
      request(a.token, '/account', 'DELETE', {
        confirmation: 'delete-account',
      }),
    ]);
    expect(deleted.statusCode, deleted.body).toBe(200);
    expect(concurrent.statusCode, concurrent.body).toBe(200);
    expect(concurrent.json()).toEqual(deleted.json());
    live.delete(a.subject.sessionId);
    expect(
      (
        await request(a.token, '/account', 'DELETE', {
          confirmation: 'delete-account',
        })
      ).json(),
    ).toEqual(deleted.json());
    expect((await request(second.token, '/journal-sync')).statusCode).toBe(401);
    const fresh = provider(a.subject.authUserId);
    expect(
      (
        await request(fresh.token, '/auth/session', 'POST', {
          deviceId: randomUUID(),
        })
      ).statusCode,
    ).toBe(401);
    expect(
      (
        await admin.query(
          'select version_id from justgo.journal_versions where user_id=$1',
          [a.session.userId],
        )
      ).rows,
    ).toHaveLength(0);
  });
  it('persists pending Auth cleanup and retries the original proof before returning successful account deletion', async () => {
    const a = await signIn(),
      entry = await completion();
    await restore(a.token, [entry]);
    await save(a.token, [version(entry.id)]);
    failedAuthDeletes.add(a.subject.authUserId);
    const failed = await request(a.token, '/account', 'DELETE', {
      confirmation: 'delete-account',
    });
    expect(failed.statusCode).toBe(503);
    expect(failed.json().code).toBe('UNAVAILABLE');
    expect((await request(a.token, '/auth/session')).statusCode).toBe(401);
    expect(
      (
        await admin.query(
          'select completed_at from justgo.managed_auth_deletions where user_id=$1',
          [a.session.userId],
        )
      ).rows,
    ).toEqual([{ completed_at: null }]);
    expect(
      (
        await admin.query(
          'select version_id from justgo.journal_versions where user_id=$1',
          [a.session.userId],
        )
      ).rows,
    ).toEqual([]);
    const retried = await request(a.token, '/account', 'DELETE', {
      confirmation: 'delete-account',
    });
    expect(retried.statusCode, retried.body).toBe(200);
    expect(
      (
        await admin.query(
          'select completed_at is not null as done from justgo.managed_auth_deletions where user_id=$1',
          [a.session.userId],
        )
      ).rows,
    ).toEqual([{ done: true }]);
    const before = authDeleteCalls.filter(
      (id) => id === a.subject.authUserId,
    ).length;
    expect(
      (
        await request(a.token, '/account', 'DELETE', {
          confirmation: 'delete-account',
        })
      ).json(),
    ).toEqual(retried.json());
    expect(
      authDeleteCalls.filter((id) => id === a.subject.authUserId),
    ).toHaveLength(before);
  });
});
