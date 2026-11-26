import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash, randomUUID as randomUUIDv4 } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  readPolicy,
  uploadCredentials,
  databaseConnection,
  databaseSource,
  endpointFor,
  prefixFor,
  cronJobRunDetailsDeleteAllowed,
} from './configuration.mjs';
import {
  assertRetention,
  artifactMetadata,
  uploadArtifact,
  inspectRetention,
} from './storage.mjs';
import { localRestoreConnection, restoreLocal } from './restore-local.mjs';
import { checkIn } from './monitor.mjs';
import {
  captureLedger,
  ledgerTables,
  ledgerTablesThrough,
  oldestBackupPrefix,
  reviewedMigrations,
  verifyMigrationRegistry,
} from './snapshot.mjs';
import { validateRecovery } from './recovery.mjs';

const policy = {
  version: 1,
  approvalReference: 'synthetic-owner-approval',
  accountId: 'a'.repeat(32),
  bucket: 'justgo-test',
  environment: 'staging',
  jurisdiction: 'default',
  backupDays: 7,
  ledgerDays: 7,
  lockDays: 7,
  ageRecipient: `age1${'a'.repeat(58)}`,
  sourceHost: 'db.synthetic.supabase.co',
  sourceDatabase: 'postgres',
};
const digest = (value) => createHash('sha256').update(value).digest('hex');
function credentials(claims = {}) {
  const encoded = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
  const now = Date.now();
  const jwt = `${encoded({ alg: 'HS256', typ: 'JWT' })}.${encoded({ sub: policy.accountId, iss: 'synthetic-access', aud: new URL(endpointFor(policy)).host, bucket: policy.bucket, iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + 3600, actions: ['PutObject', 'HeadObject'], paths: { prefixPaths: ['staging/database/', 'staging/ledger/'], objectPaths: [] }, ...claims })}.synthetic-signature`;
  return {
    R2_UPLOAD_ACCESS_KEY_ID: 'synthetic-access',
    R2_UPLOAD_SECRET_ACCESS_KEY: digest(jwt),
    R2_UPLOAD_SESSION_TOKEN: Buffer.from(`jwt/${jwt}`).toString('base64'),
  };
}
const lock = {
  rules: ['database', 'ledger'].map((kind) => ({
    enabled: true,
    prefix: prefixFor(policy, kind),
    condition: { type: 'Age', maxAgeSeconds: 604800 },
  })),
};
const lifecycle = {
  rules: ['database', 'ledger'].map((kind) => ({
    enabled: true,
    conditions: { prefix: prefixFor(policy, kind) },
    deleteObjectsTransition: { condition: { type: 'Age', maxAge: 604800 } },
  })),
};

test('restore rejects invalid acceptance options before reading artifacts or using a key', async () => {
  for (const hooks of [
    null,
    [],
    { beforeReconcile: true },
    { preserveOwnership: 'true' },
    { unknown: () => {} },
    Object.create({ preserveOwnership: 'false' }),
    Object.create({ preserveOwnership: true }),
    Object.defineProperty({}, 'preserveOwnership', { value: 'false' }),
    { [Symbol('preserveOwnership')]: true },
  ])
    await assert.rejects(restoreLocal({}, hooks), {
      message: 'Invalid closed-target recovery options',
    });
  for (const hooks of [
    {},
    Object.assign(Object.create(null), { preserveOwnership: true }),
    { preserveOwnership: false, beforeReconcile() {}, afterReconcile() {} },
  ])
    await assert.rejects(
      restoreLocal(
        {
          JUSTGO_RESTORE_DATABASE_URL:
            'postgres://postgres@db.example.com/justgo_restore_abcdef012345',
        },
        hooks,
      ),
      { message: 'Restore requires a dedicated disposable loopback database' },
    );
});

test('policy requires exact separately approved bytes and compatible ledger/expiry periods', () => {
  const raw = JSON.stringify(policy);
  assert.deepEqual(readPolicy(raw, digest(raw)), policy);
  assert.throws(() => readPolicy(raw, 'a'.repeat(64)), /not approved/);
  for (const change of [
    { lockDays: 8 },
    { ledgerDays: 6 },
    { ageRecipient: 'AGE-SECRET-KEY-private' },
    { unexpected: true },
  ]) {
    const value = JSON.stringify({ ...policy, ...change });
    assert.throws(() => readPolicy(value, digest(value)));
  }
});
test('cron history DELETE requires explicit approved bytes for the current staging source', () => {
  const approved = {
    ...policy,
    sourceHost: 'db.gcjmvtsisivxxorstvkb.supabase.co',
    sourceProjectRef: 'gcjmvtsisivxxorstvkb',
    allowCronJobRunDetailsDelete: true,
  };
  const raw = JSON.stringify(approved);
  assert.equal(
    cronJobRunDetailsDeleteAllowed(readPolicy(raw, digest(raw))),
    true,
  );
  const pooler = JSON.stringify({
    ...approved,
    sourceHost: 'aws-1-us-east-1.pooler.supabase.com',
  });
  assert.equal(
    cronJobRunDetailsDeleteAllowed(readPolicy(pooler, digest(pooler))),
    true,
  );
  // The retired Canada project keeps no exception after the US move.
  const canada = 'kmcpcauaxlgpevkkenwd';
  for (const sourceHost of [
    `db.${canada}.supabase.co`,
    'aws-0-ca-central-1.pooler.supabase.com',
  ]) {
    const retired = JSON.stringify({
      ...approved,
      sourceHost,
      sourceProjectRef: canada,
    });
    assert.throws(
      () => readPolicy(retired, digest(retired)),
      /Cron history DELETE exception/,
    );
  }
  assert.throws(
    () => readPolicy(raw, digest(JSON.stringify(policy))),
    /not approved/,
  );
  assert.equal(cronJobRunDetailsDeleteAllowed(undefined), false);
  assert.equal(cronJobRunDetailsDeleteAllowed(policy), false);
  assert.equal(
    cronJobRunDetailsDeleteAllowed({
      ...policy,
      environment: 'production',
      allowCronJobRunDetailsDelete: false,
    }),
    false,
  );
  for (const change of [
    { environment: 'production' },
    { sourceDatabase: 'other' },
    { sourceProjectRef: undefined },
    {
      sourceProjectRef: 'a'.repeat(20),
      sourceHost: `db.${'a'.repeat(20)}.supabase.co`,
    },
    { sourceHost: 'db.foreign.supabase.co' },
    { allowCronJobRunDetailsDelete: 'true' },
  ]) {
    const candidate = JSON.stringify({ ...approved, ...change });
    assert.throws(() => readPolicy(candidate, digest(candidate)));
  }
});
test('database backup source is fixed, verified TLS, dedicated reader with no URL override', () => {
  const value =
    'postgres://justgo_backup:synthetic@db.synthetic.supabase.co:5432/postgres';
  assert.equal(databaseConnection(value, policy).ssl.rejectUnauthorized, true);
  assert.equal(databaseSource(policy), 'db.synthetic.supabase.co/postgres');
  for (const bad of [
    value + '?sslmode=disable',
    value.replace('justgo_backup', 'postgres'),
    value.replace(':5432', ':6543'),
    value.replace('db.synthetic', 'db.other'),
    value + '#fragment',
  ])
    assert.throws(() => databaseConnection(bad, policy));
});
test('session-pooler backups bind the approved project login and recovery source', () => {
  const project = 'a'.repeat(20);
  const pooler = {
    ...policy,
    sourceHost: 'aws-0-ca-central-1.pooler.supabase.com',
    sourceProjectRef: project,
  };
  const raw = JSON.stringify(pooler);
  assert.deepEqual(readPolicy(raw, digest(raw)), pooler);
  const value = `postgres://justgo_backup.${project}:synthetic@${pooler.sourceHost}:5432/postgres`;
  const connection = databaseConnection(value, pooler);
  assert.equal(connection.user, `justgo_backup.${project}`);
  assert.equal(connection.ssl.rejectUnauthorized, true);
  assert.equal(connection.options, '-c default_transaction_read_only=on');
  assert.equal(
    databaseSource(pooler),
    `${project}@${pooler.sourceHost}/postgres`,
  );
  assert.notEqual(
    databaseSource(pooler),
    databaseSource({ ...pooler, sourceProjectRef: 'b'.repeat(20) }),
  );
  for (const bad of [
    value.replace(project, 'b'.repeat(20)),
    value.replace(`justgo_backup.${project}`, 'justgo_backup'),
    value.replace('justgo_backup', 'postgres'),
    value.replace(':5432', ':6543'),
    value.replace('aws-0-ca-central-1', 'aws-1-ca-central-1'),
    value.replace('/postgres', '/other'),
    value + '?sslmode=disable',
  ])
    assert.throws(() => databaseConnection(bad, pooler));
  for (const invalid of [
    { ...pooler, sourceProjectRef: undefined },
    { ...pooler, sourceProjectRef: 'bad' },
    { ...pooler, sourceHost: `db.${'b'.repeat(20)}.supabase.co` },
  ]) {
    const bytes = JSON.stringify(invalid);
    assert.throws(() => readPolicy(bytes, digest(bytes)));
    assert.throws(() => databaseConnection(value, invalid));
    assert.throws(() => databaseSource(invalid));
  }
});
test('uploader rejects long-lived, delete-capable, wildcard, stale or wrong-bucket credentials', () => {
  assert.equal(uploadCredentials(credentials(), policy).retries, 0);
  for (const claims of [
    { actions: ['PutObject', 'DeleteObject'] },
    { scope: 'object-read-write' },
    { bucket: 'elsewhere' },
    { exp: 1 },
    { paths: { prefixPaths: ['staging/'] } },
    { aud: 'malicious.test' },
  ])
    assert.throws(
      () => uploadCredentials(credentials(claims), policy),
      /PutObject/,
    );
  assert.throws(() => uploadCredentials({}, policy));
});
test('retention requires full matching prefixes and rejects conflicting indefinite/early expiry rules', () => {
  assertRetention(policy, lock, lifecycle);
  assert.throws(() => assertRetention(policy, { rules: [] }, lifecycle));
  assert.throws(() =>
    assertRetention(
      policy,
      {
        rules: [
          ...lock.rules,
          { enabled: true, prefix: '', condition: { type: 'Indefinite' } },
        ],
      },
      lifecycle,
    ),
  );
  assert.throws(() =>
    assertRetention(policy, lock, {
      rules: [
        ...lifecycle.rules,
        {
          enabled: true,
          conditions: { prefix: 'staging/' },
          deleteObjectsTransition: { condition: { type: 'Age', maxAge: 10 } },
        },
      ],
    }),
  );
  assert.throws(() =>
    assertRetention(policy, lock, { rules: lifecycle.rules.slice(1) }),
  );
});
test('retention inspection only reads exact account paths and fails on provider errors', async () => {
  const paths = [];
  await inspectRetention(policy, 'synthetic', async (url, init) => {
    paths.push(url);
    assert.equal(init.redirect, 'error');
    return Response.json({
      success: true,
      result: url.endsWith('/lock')
        ? lock
        : url.endsWith('/lifecycle')
          ? lifecycle
          : url.endsWith('/managed')
            ? { enabled: false }
            : { domains: [] },
    });
  });
  assert.equal(paths.length, 4);
  await assert.rejects(
    inspectRetention(
      policy,
      'synthetic',
      async () => new Response('', { status: 403 }),
    ),
    /inspection/,
  );
});
test('only ciphertext uploads; uncertain PUT is read back once without a second mutation', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'justgo-backup-test-'));
  try {
    const path = join(dir, 'sample.age');
    await writeFile(path, 'private journal plaintext');
    await assert.rejects(artifactMetadata(path), /ciphertext/);
    await writeFile(path, 'age-encryption.org/v1\n' + 'x'.repeat(200));
    const metadata = await artifactMetadata(path);
    const calls = [];
    const send = async (input, init) => {
      const method = init.method ?? input.method;
      calls.push(method);
      if (method === 'PUT') {
        for await (const chunk of init.body) assert.ok(chunk.length);
        throw new Error('uncertain');
      }
      return new Response(null, {
        headers: {
          'content-length': String(metadata.bytes),
          'x-amz-meta-sha256': metadata.sha256,
        },
      });
    };
    const result = await uploadArtifact(
      policy,
      uploadCredentials(credentials(), policy),
      'database',
      path,
      '2026-10-28T00:00:00.000Z-00000000-0000-4000-8000-000000000000',
      metadata,
      send,
    );
    assert.deepEqual(calls, ['PUT', 'HEAD']);
    assert.equal(result.sha256, metadata.sha256);
    await assert.rejects(
      uploadArtifact(
        policy,
        uploadCredentials(credentials(), policy),
        'ledger',
        path,
        '2026-10-28T00:00:00.000Z-00000000-0000-4000-8000-000000000000',
        metadata,
        async (input, init) => {
          if (init.method === 'PUT')
            for await (const chunk of init.body) assert.ok(chunk.length);
          return new Response(null, { status: 404 });
        },
      ),
      /verified/,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test('monitor emits fixed classification only and observes delivery failure', async () => {
  const dsn = `https://${'b'.repeat(32)}@o123.ingest.us.sentry.io/456`;
  const id = await checkIn(
    dsn,
    'justgo-staging-backup-health',
    'in_progress',
    undefined,
    async (url, init) => {
      assert.equal(url, 'https://o123.ingest.us.sentry.io/api/456/envelope/');
      const payload = JSON.parse(init.body.split('\n')[2]);
      assert.deepEqual(Object.keys(payload), [
        'check_in_id',
        'monitor_slug',
        'status',
      ]);
      return new Response(null, { status: 200 });
    },
  );
  assert.match(id, /^[a-f0-9]{32}$/);
  await assert.rejects(
    checkIn(
      dsn,
      'justgo-staging-backup-health',
      'ok',
      id,
      async () => new Response('', { status: 503 }),
    ),
    /delivery/,
  );
  for (const oldSlug of ['justgo-staging-ledger', 'justgo-staging-database'])
    await assert.rejects(
      checkIn(dsn, oldSlug, 'ok', id, async () => assert.fail('no request')),
      /configuration/,
    );
});
const migrations = new URL('../../apps/api/drizzle/', import.meta.url).pathname;
const journal = reviewedMigrations(migrations);
const latestTag = journal.at(-1).tag;
const hostedTag = '0026_challenge_additions';
const historyRows = (entries) =>
  entries.map(({ hash, created_at }) => ({ hash, created_at }));
const prefixDigest = (tag) =>
  digest(
    JSON.stringify(
      historyRows(
        journal.slice(0, journal.findIndex((e) => e.tag === tag) + 1),
      ),
    ),
  );
const recordingClient = (statements) => ({
  query: async (sql) => {
    statements.push(sql);
    return { rows: [] };
  },
});
test('ledger covers independent app and Auth state but never reads private writing', async () => {
  const statements = [];
  const encoded = await captureLedger(recordingClient(statements), {
    capturedAt: '2026-10-28T00:00:00.000Z',
    migrationTag: latestTag,
  });
  const ledger = JSON.parse(encoded);
  assert.equal(ledger.migrationTag, latestTag);
  assert.deepEqual(Object.keys(ledger.tables), [
    ...Object.keys(ledgerTables),
    'auth_users',
    'auth_sessions',
    'auth_refresh_tokens',
  ]);
  assert.doesNotMatch(
    statements.join('\n'),
    /journal_versions|reflection|from justgo.attempts/,
  );
  assert.match(statements.join('\n'), /data_epoch,data_deleted_at/);
});
test('a ledger of the hosted prefix reads only the tables and columns that prefix created (#616)', async () => {
  const statements = [];
  const ledger = JSON.parse(
    await captureLedger(recordingClient(statements), {
      capturedAt: '2026-11-26T00:00:00.000Z',
      migrationTag: hostedTag,
    }),
  );
  assert.equal(ledger.migrationTag, hostedTag);
  assert.deepEqual(Object.keys(ledger.tables), [
    ...Object.keys(ledgerTables).filter(
      (name) => name !== 'app_store_subscriptions',
    ),
    'auth_users',
    'auth_sessions',
    'auth_refresh_tokens',
  ]);
  assert.doesNotMatch(statements.join('\n'), /app_store_subscriptions|guest/);
  assert.ok(
    statements.includes(
      'select auth_user_id,user_id from justgo.managed_auth_accounts',
    ),
  );
  await assert.rejects(
    captureLedger(recordingClient([]), {
      capturedAt: '2026-11-26T00:00:00.000Z',
    }),
    /migration prefix/,
  );
});
test('each migration prefix replays exactly the ledger columns it created', () => {
  assert.deepEqual(ledgerTablesThrough(latestTag), { ...ledgerTables });
  const hosted = ledgerTablesThrough(hostedTag);
  assert.equal(Object.hasOwn(hosted, 'app_store_subscriptions'), false);
  assert.equal(hosted.managed_auth_accounts, 'auth_user_id,user_id');
  assert.equal(hosted.users, ledgerTables.users);
  const answerOrder = ledgerTablesThrough('0029_billing_answer_order');
  assert.equal(
    answerOrder.app_store_subscriptions,
    'original_transaction_id,user_id,product_id,environment,expires_at,revoked_at,latest_transaction_id,app_account_token,signed_at',
  );
  assert.equal(answerOrder.managed_auth_accounts, 'auth_user_id,user_id');
  assert.throws(() => ledgerTablesThrough('9999_unknown'), /migration prefix/);
});
const registry = (rows) =>
  verifyMigrationRegistry({ query: async () => ({ rows }) }, migrations);
test('a source at a strict prefix of the reviewed journal is accepted and named (#616)', async () => {
  const oldest = journal.findIndex((entry) => entry.tag === oldestBackupPrefix);
  assert.ok(
    oldest >= 0 && oldest <= journal.findIndex((e) => e.tag === hostedTag),
  );
  for (const count of [oldest + 1, 27, journal.length]) {
    const rows = historyRows(journal.slice(0, count));
    assert.deepEqual(await registry(rows), {
      migrationTag: journal[count - 1].tag,
      migrationDigest: digest(JSON.stringify(rows)),
    });
  }
  assert.equal(
    (await registry(historyRows(journal.slice(0, 27)))).migrationTag,
    hostedTag,
  );
});
test('a source history that is not a reviewed prefix is refused (#616)', async () => {
  const rows = historyRows(journal);
  const hosted = rows.slice(0, 27);
  const swapped = [...hosted];
  [swapped[20], swapped[21]] = [swapped[21], swapped[20]];
  const refused = {
    empty: [],
    'older than the oldest replayable prefix': rows.slice(
      0,
      journal.findIndex((entry) => entry.tag === oldestBackupPrefix),
    ),
    'a different hash': hosted.map((row, index) =>
      index === 10 ? { ...row, hash: 'f'.repeat(64) } : row,
    ),
    'a different when': hosted.map((row, index) =>
      index === 26
        ? { ...row, created_at: String(Number(row.created_at) + 1) }
        : row,
    ),
    'a gap': [...hosted.slice(0, 5), ...rows.slice(6, 28)],
    'a reordering': swapped,
    'a duplicate row': [...hosted, hosted.at(-1)],
    'an unknown row after the journal': [
      ...rows,
      { hash: 'e'.repeat(64), created_at: '9999999999999' },
    ],
    'an unknown row after the prefix': [
      ...hosted,
      { hash: 'e'.repeat(64), created_at: rows[27].created_at },
    ],
    'an extra field': hosted.map((row, index) =>
      index === 0 ? { ...row, id: 1 } : row,
    ),
  };
  for (const [name, history] of Object.entries(refused))
    await assert.rejects(registry(history), /migrations differ/, name);
});
test('restore accepts only disposable loopback target and a complete writer-fenced newer ledger', () => {
  assert.equal(
    localRestoreConnection(
      'postgres://postgres:x@127.0.0.1:5432/justgo_restore_aabbccddeeff',
    ).ssl,
    false,
  );
  for (const value of [
    'postgres://postgres:x@db.example/justgo_restore_aabbccddeeff',
    'postgres://postgres:x@127.0.0.1/justgo_test',
    'postgres://postgres:x@127.0.0.1/justgo_restore_aabbccddeeff?host=hosted',
  ])
    assert.throws(() => localRestoreConnection(value));
  const evidence = {
    version: 1,
    approvalReference: 'synthetic-recovery',
    source: 'source/postgres',
    databaseSha256: 'a'.repeat(64),
    databaseCapturedAt: '2026-10-27T04:43:00.000Z',
    ledgerSha256: 'b'.repeat(64),
    migrationDigest: prefixDigest(latestTag),
    writesFencedAt: '2026-10-28T01:00:00.000Z',
    currentLedgerConfirmedAt: '2026-10-28T01:05:00.000Z',
    invalidateAllSessions: true,
  };
  const ledger = {
    format: 'justgo-recovery-ledger',
    version: 1,
    source: 'source/postgres',
    sourceSha: 'd'.repeat(40),
    capturedAt: '2026-10-28T01:02:00.000Z',
    migrationTag: latestTag,
    migrationDigest: prefixDigest(latestTag),
    tables: Object.fromEntries(
      [
        ...Object.keys(ledgerTables),
        'auth_users',
        'auth_sessions',
        'auth_refresh_tokens',
      ].map((name) => [name, []]),
    ),
  };
  const artifacts = {
    databaseSha256: evidence.databaseSha256,
    ledgerSha256: evidence.ledgerSha256,
  };
  assert.deepEqual(validateRecovery(ledger, evidence, artifacts), evidence);
  assert.throws(
    () =>
      validateRecovery(
        { ...ledger, capturedAt: '2026-10-28T00:23:00.000Z' },
        evidence,
        artifacts,
      ),
    /writers closed/,
  );
  assert.throws(
    () => validateRecovery({ ...ledger, tables: {} }, evidence, artifacts),
    /Incomplete/,
  );
  assert.throws(
    () =>
      validateRecovery(
        ledger,
        { ...evidence, databaseCapturedAt: '2026-10-28T02:00:00.000Z' },
        artifacts,
      ),
    /writers closed/,
  );
  assert.throws(() =>
    validateRecovery(
      ledger,
      { ...evidence, invalidateAllSessions: false },
      artifacts,
    ),
  );
  assert.throws(
    () =>
      validateRecovery(ledger, evidence, {
        ...artifacts,
        ledgerSha256: 'f'.repeat(64),
      }),
    /writers closed/,
  );
});
test('restore replays a prefix ledger only when its migration prefix, digest and table set agree (#616)', () => {
  const tablesThrough = (tag) =>
    Object.fromEntries(
      [
        ...Object.keys(ledgerTablesThrough(tag)),
        'auth_users',
        'auth_sessions',
        'auth_refresh_tokens',
      ].map((name) => [name, []]),
    );
  const evidence = {
    version: 1,
    approvalReference: 'synthetic-recovery',
    source: 'source/postgres',
    databaseSha256: 'a'.repeat(64),
    databaseCapturedAt: '2026-11-26T04:43:00.000Z',
    ledgerSha256: 'b'.repeat(64),
    migrationDigest: prefixDigest(hostedTag),
    writesFencedAt: '2026-11-26T05:00:00.000Z',
    currentLedgerConfirmedAt: '2026-11-26T05:05:00.000Z',
    invalidateAllSessions: true,
  };
  const ledger = {
    format: 'justgo-recovery-ledger',
    version: 1,
    source: 'source/postgres',
    sourceSha: 'd'.repeat(40),
    capturedAt: '2026-11-26T05:02:00.000Z',
    migrationTag: hostedTag,
    migrationDigest: prefixDigest(hostedTag),
    tables: tablesThrough(hostedTag),
  };
  const artifacts = {
    databaseSha256: evidence.databaseSha256,
    ledgerSha256: evidence.ledgerSha256,
  };
  assert.deepEqual(validateRecovery(ledger, evidence, artifacts), evidence);
  const managed = {
    ...ledger,
    tables: {
      ...ledger.tables,
      managed_auth_accounts: [
        { auth_user_id: randomUUIDv4(), user_id: randomUUIDv4(), guest: false },
      ],
    },
  };
  const refused = {
    'the full set under the hosted prefix': [
      { ...ledger, tables: tablesThrough(latestTag) },
      /Incomplete/,
    ],
    'the hosted set under the full prefix': [
      {
        ...ledger,
        migrationTag: latestTag,
        migrationDigest: prefixDigest(latestTag),
      },
      /Incomplete/,
    ],
    'a column the hosted prefix lacks': [
      managed,
      /Invalid recovery ledger record/,
    ],
    'a digest of another prefix': [
      { ...ledger, migrationDigest: prefixDigest(latestTag) },
      /migration prefix/,
    ],
    'no prefix': [{ ...ledger, migrationTag: undefined }, /migration prefix/],
    'an unknown prefix': [
      { ...ledger, migrationTag: '9999_unknown' },
      /migration prefix/,
    ],
    'a prefix older than the oldest replayable one': [
      {
        ...ledger,
        migrationTag: '0025_users_id_immutable',
        migrationDigest: prefixDigest('0025_users_id_immutable'),
      },
      /migration prefix/,
    ],
  };
  for (const [name, [candidate, error]] of Object.entries(refused))
    assert.throws(
      () =>
        validateRecovery(
          candidate,
          { ...evidence, migrationDigest: candidate.migrationDigest },
          artifacts,
        ),
      error,
      name,
    );
});
test('scheduled copies remain opt-in, protected, pinned, sequential and publish no artifacts', async () => {
  const workflow = await readFile(
    new URL('../../.github/workflows/database-backups.yml', import.meta.url),
    'utf8',
  );
  assert.match(workflow, /vars.JUSTGO_BACKUPS_ENABLED == 'approved'/);
  assert.match(workflow, /environment: database-backups/);
  assert.match(workflow, /cancel-in-progress: false/);
  assert.match(workflow, /43 4 \* \* \*/);
  assert.match(workflow, /23 \* \* \* \*/);
  assert.match(workflow, /apt.postgresql.org.sh -y/);
  assert.doesNotMatch(workflow, /upload-artifact@|AGE_SECRET|OFFLINE_KEY/);
  // The parent reaches only the mint step, which runs just before the backup
  // step. The backup step reads the one-hour uploader from GITHUB_ENV, so it
  // names no R2_UPLOAD_* secret that would override it.
  const steps = workflow.split(/\n(?= {6}- )/);
  const parentSteps = steps.filter((step) => /R2_PARENT/.test(step));
  assert.equal(parentSteps.length, 1);
  assert.match(
    parentSteps[0],
    /run: node scripts\/backups\/mint-upload-credentials\.mjs\s*$/,
  );
  assert.match(parentSteps[0], /R2_UPLOAD_TTL_SECONDS: '3600'/);
  const backupStep = steps[steps.indexOf(parentSteps[0]) + 1];
  assert.match(backupStep, /run: node scripts\/backups\/run\.mjs/);
  assert.doesNotMatch(
    workflow,
    /R2_UPLOAD_(?:ACCESS_KEY_ID|SECRET_ACCESS_KEY|SESSION_TOKEN)/,
  );
  assert.match(workflow, /checkout@[a-f0-9]{40}/);
  assert.match(workflow, /github.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /actions: read/);
  assert.match(workflow, /BACKUP_ACTIONS_TOKEN: \$\{\{ github.token \}\}/);
  assert.doesNotMatch(
    workflow,
    /actions: write|secrets\.(?:GH|GITHUB|BACKUP_ACTIONS)_TOKEN/,
  );
  const expression = workflow.match(/^run-name: \$\{\{ (.+) \}\}$/m)?.[1];
  assert.ok(expression);
  // The expression is repository source, not provider input. Exercise the exact
  // title selection used to distinguish successful database and ledger runs.
  const title = new Function('github', 'inputs', `return (${expression});`);
  for (const [event, schedule, kind, expected] of [
    ['schedule', '43 4 * * *', undefined, 'database'],
    ['schedule', '23 * * * *', undefined, 'ledger'],
    ['workflow_dispatch', undefined, 'database', 'database'],
    ['workflow_dispatch', undefined, 'ledger', 'ledger'],
  ])
    assert.equal(
      title({ event_name: event, event: { schedule } }, { kind }),
      `Encrypted ${expected} recovery copy`,
    );
});

test('offline credential minting signs only upload/readback with bounded expiry', async () => {
  const { mintUploadCredentials } =
    await import('./mint-upload-credentials.mjs');
  const { createHmac } = await import('node:crypto');
  const now = Date.now();
  const values = mintUploadCredentials(
    policy,
    'd'.repeat(32),
    'e'.repeat(64),
    86400,
    now,
  );
  assert.equal(
    uploadCredentials(values, policy, now).accessKeyId,
    'd'.repeat(32),
  );
  const jwt = Buffer.from(values.R2_UPLOAD_SESSION_TOKEN, 'base64')
    .toString()
    .slice(4);
  const [header, payload, signature] = jwt.split('.');
  assert.equal(
    signature,
    createHmac('sha256', 'e'.repeat(64))
      .update(`${header}.${payload}`)
      .digest('base64url'),
  );
  assert.throws(
    () =>
      mintUploadCredentials(policy, 'd'.repeat(32), 'e'.repeat(64), 8 * 86400),
    /inputs/,
  );
  assert.doesNotMatch(JSON.stringify(values), new RegExp('e'.repeat(64)));
});
test('the workflow mints only a masked one-hour uploader into GITHUB_ENV', async () => {
  const { main, backupWorkflowRef } =
    await import('./mint-upload-credentials.mjs');
  const raw = JSON.stringify(policy);
  const parentSecret = 'e'.repeat(64);
  const base = {
    GITHUB_ACTIONS: 'true',
    CI: 'true',
    GITHUB_WORKFLOW_REF: backupWorkflowRef,
    GITHUB_ENV: '/synthetic/github-env',
    BACKUP_POLICY_JSON: raw,
    BACKUP_POLICY_SHA256: digest(raw),
    R2_PARENT_ACCESS_KEY_ID: 'd'.repeat(32),
    R2_PARENT_SECRET_ACCESS_KEY: parentSecret,
    R2_UPLOAD_TTL_SECONDS: '3600',
  };
  const recorder = () => {
    const events = [];
    return {
      events,
      io: {
        appendFile: async (path, text) => events.push(['env', path, text]),
        writeFile: async () => events.push(['file']),
        log: (line) => events.push(['log', line]),
      },
    };
  };

  const ok = recorder();
  const before = Date.now();
  await main(base, ok.io);
  const env = ok.events.find(([kind]) => kind === 'env');
  assert.equal(env[1], '/synthetic/github-env');
  const values = Object.fromEntries(
    env[2]
      .trimEnd()
      .split('\n')
      .map((line) => [
        line.slice(0, line.indexOf('=')),
        line.slice(line.indexOf('=') + 1),
      ]),
  );
  assert.deepEqual(Object.keys(values), [
    'R2_UPLOAD_ACCESS_KEY_ID',
    'R2_UPLOAD_SECRET_ACCESS_KEY',
    'R2_UPLOAD_SESSION_TOKEN',
  ]);
  assert.equal(uploadCredentials(values, policy).accessKeyId, 'd'.repeat(32));
  const claims = JSON.parse(
    Buffer.from(
      Buffer.from(values.R2_UPLOAD_SESSION_TOKEN, 'base64')
        .toString()
        .split('.')[1],
      'base64url',
    ).toString(),
  );
  assert.equal(claims.exp - claims.iat, 3600);
  assert.ok(claims.iat * 1000 >= before - 1000);
  // Every value is masked before it is written, and no log line carries one.
  const envIndex = ok.events.indexOf(env);
  for (const value of Object.values(values))
    assert.ok(
      ok.events
        .slice(0, envIndex)
        .some(
          ([kind, line]) => kind === 'log' && line === `::add-mask::${value}`,
        ),
    );
  for (const [kind, line] of ok.events)
    if (kind === 'log' && !line.startsWith('::add-mask::'))
      assert.ok(Object.values(values).every((value) => !line.includes(value)));
  assert.ok(!JSON.stringify(ok.events).includes(parentSecret));
  assert.ok(!ok.events.some(([kind]) => kind === 'file'));

  for (const [change, message] of [
    [
      {
        GITHUB_WORKFLOW_REF:
          'anthonyyoo24/justgo/.github/workflows/database-backups.yml@refs/heads/feature',
      },
      /Only the main database-backups workflow/,
    ],
    [
      {
        GITHUB_WORKFLOW_REF:
          'anthonyyoo24/justgo/.github/workflows/ci.yml@refs/heads/main',
      },
      /Only the main database-backups workflow/,
    ],
    [{ GITHUB_ENV: '' }, /Only the main database-backups workflow/],
    [{ R2_UPLOAD_TTL_SECONDS: '86400' }, /exactly one hour/],
    [{ GITHUB_ACTIONS: undefined }, /forbidden in CI/],
  ]) {
    const refused = recorder();
    await assert.rejects(main({ ...base, ...change }, refused.io), message);
    assert.deepEqual(refused.events, []);
  }
});
test('a public recovery bucket is refused even when retention rules match', async () => {
  await assert.rejects(
    inspectRetention(policy, 'synthetic', async (url) =>
      Response.json({
        success: true,
        result: url.endsWith('/lock')
          ? lock
          : url.endsWith('/lifecycle')
            ? lifecycle
            : url.endsWith('/managed')
              ? { enabled: true }
              : { domains: [] },
      }),
    ),
    /publicly accessible/,
  );
});
