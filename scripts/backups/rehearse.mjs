import assert from 'node:assert/strict';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inspect } from 'node:util';
import { Client, Pool, escapeIdentifier, escapeLiteral } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { localTestDatabaseUrl } from '../../apps/api/scripts/local-test-database.ts';
import { IdentityService } from '../../apps/api/src/identity/service.ts';
import { DeleteAccountService } from '../../apps/api/src/identity/delete-account.ts';
import { DeleteDataService } from '../../apps/api/src/data-sync/deletion.ts';
import { artifactMetadata } from './storage.mjs';
import { encryptSnapshot } from './snapshot.mjs';
import { verifyBackupRole } from './backup-role.mjs';
import { restoreLocal } from './restore-local.mjs';
import {
  cleanupRehearsal,
  dropStaleRehearsal,
  pendingDatabases,
  rehearsalLocked,
  rehearsalMarker,
} from './rehearsal-cleanup.mjs';
import { readPolicy } from './configuration.mjs';
import { rehearseRecoveryFence } from './recovery-fence-fixture.mjs';

const migrations = new URL('../../apps/api/drizzle/', import.meta.url).pathname;
const reviewedAccessSql = new URL(
  './recovery-target-access.sql',
  import.meta.url,
);
const secret = () => randomBytes(32).toString('hex');
const proposal = () => ({
  credential: secret(),
  deviceId: randomUUID(),
  sessionId: randomUUID(),
  sessionToken: secret(),
});

async function reviewedAccess(client, change) {
  const sql = await readFile(reviewedAccessSql, 'utf8');
  await client.query("begin; set local search_path to ''");
  try {
    if (change) await client.query(change);
    const { rows } = await client.query(sql);
    return rows[0].reviewed_access.metadata;
  } finally {
    await client.query('rollback');
  }
}

async function capturedOutput(run) {
  const output = [];
  const streams = [process.stdout, process.stderr].map((stream) => {
    const write = stream.write;
    stream.write = (chunk, ...rest) => {
      output.push(String(chunk));
      return write.call(stream, chunk, ...rest);
    };
    return () => (stream.write = write);
  });
  try {
    return {
      error: await run().then(
        () => undefined,
        (error) => error,
      ),
      output,
    };
  } finally {
    for (const restore of streams) restore();
  }
}

/**
 * Exercise encrypted backup, privilege-drift rejection and deletion replay using
 * synthetic records in two run-owned databases on the guarded loopback fixture.
 * First drops a killed run's backup role and marked databases, unless another run holds the
 * rehearsal lock, then cleans up only resources this run created.
 * The minimal Auth fixture does not establish hosted Supabase restore compatibility.
 *
 * @param env Local administrator/runtime URLs and PostgreSQL/age tool locations.
 * @returns Resolves after the restore assertions and owned-resource cleanup pass.
 */
export async function rehearse(env = process.env) {
  const adminUrl = localTestDatabaseUrl(env.JUSTGO_TEST_ADMIN_DATABASE_URL);
  if (adminUrl.username !== 'postgres' || env.DATABASE_SSL !== 'disable')
    throw new Error('Local administrator and disabled loopback SSL required');
  const suffix = randomBytes(6).toString('hex');
  const sourceName = `justgo_restore_${suffix}`;
  const targetName = `justgo_restore_${randomBytes(6).toString('hex')}`;
  const rejectedName = `justgo_restore_${randomBytes(6).toString('hex')}`;
  const clients = [],
    pools = [],
    ownedDatabases = [];
  let admin, failure;
  let ownsRole = false;
  let step = 'connect';
  const pgBin = env.JUSTGO_PG_BIN || '';
  const ageBin = env.AGE_BIN || 'age';
  const sourceConfig = {
    host: adminUrl.hostname,
    port: Number(adminUrl.port || 5432),
    user: 'postgres',
    password: decodeURIComponent(adminUrl.password),
    database: sourceName,
    ssl: false,
  };
  const directory = await mkdtemp(join(tmpdir(), 'justgo-recovery-rehearsal-'));
  try {
    admin = new Client({ connectionString: adminUrl.href, ssl: false });
    await admin.connect();
    const createOwnedDatabase = async (name) => {
      const database = escapeIdentifier(name);
      await admin.query(`create database ${database} template template0`);
      ownedDatabases.push(name);
      await admin.query(
        `comment on database ${database} is ${escapeLiteral(rehearsalMarker)}`,
      );
    };
    step = 'isolated setup';
    await dropStaleRehearsal(admin);
    const password = secret();
    await admin.query(
      await readFile(new URL('./backup-role.sql', import.meta.url), 'utf8'),
    );
    ownsRole = true;
    await admin.query(`alter role justgo_backup password '${password}'`);
    await admin.query(
      `comment on role justgo_backup is ${escapeLiteral(pendingDatabases([sourceName, targetName, rejectedName]))}`,
    );
    for (const name of [sourceName, targetName])
      await createOwnedDatabase(name);
    const source = new Client(sourceConfig);
    clients.push(source);
    await source.connect();
    await source.query(
      `create schema justgo authorization justgo_migrator; create schema drizzle authorization justgo_migrator; grant create on database ${sourceName} to justgo_migrator; revoke create on schema public from public; grant usage on schema justgo to justgo_runtime; set role justgo_migrator`,
    );
    const journal = JSON.parse(
      await readFile(join(migrations, 'meta/_journal.json'), 'utf8'),
    );
    await source.query(
      'create table drizzle.__drizzle_migrations (id serial primary key,hash text not null,created_at bigint)',
    );
    for (const entry of journal.entries) {
      assert.match(entry.tag, /^\d{4}_[a-z0-9_]+$/);
      const sql = await readFile(join(migrations, `${entry.tag}.sql`), 'utf8');
      await source.query(sql);
      await source.query(
        'insert into drizzle.__drizzle_migrations(hash,created_at) values($1,$2)',
        [createHash('sha256').update(sql).digest('hex'), entry.when],
      );
    }
    await source.query(`reset role;
      create schema auth;
      create table auth.users(id uuid primary key);
      create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id) on delete cascade,not_after timestamptz);
      create table auth.refresh_tokens(id bigint primary key,user_id uuid references auth.users(id) on delete cascade,session_id uuid references auth.sessions(id) on delete cascade,revoked boolean)`);
    step = 'bounded recovery fence';
    await rehearseRecoveryFence(sourceConfig);
    const runtime = localTestDatabaseUrl(env.DATABASE_URL);
    if (runtime.username !== 'justgo_runtime')
      throw new Error('Restricted runtime role required');
    const pool = new Pool({
      ...sourceConfig,
      user: 'justgo_runtime',
      password: decodeURIComponent(runtime.password),
      max: 1,
    });
    pools.push(pool);
    const identity = new IdentityService(drizzle(pool), {
      rateKey: secret(),
      managedAuthDeletion: async (id) => {
        await source.query('delete from auth.users where id=$1', [id]);
      },
    });
    const deleted = proposal(),
      erased = proposal(),
      revoked = proposal();
    const deletedOwner = await identity.bootstrap(deleted);
    const erasedOwner = await identity.bootstrap(erased);
    const revokedOwner = await identity.bootstrap(revoked);
    const subject = randomUUID(),
      authSession = randomUUID();
    await source.query('insert into auth.users(id) values($1)', [subject]);
    await source.query('insert into auth.sessions(id,user_id) values($1,$2)', [
      authSession,
      subject,
    ]);
    await source.query(
      'insert into auth.refresh_tokens(id,user_id,session_id,revoked) values(1,$1,$2,false)',
      [subject, authSession],
    );
    await source.query(
      'insert into justgo.managed_auth_accounts(auth_user_id,user_id) values($1,$2)',
      [subject, deletedOwner.userId],
    );
    await source.query(
      "insert into justgo.managed_auth_sessions(id,auth_user_id,user_id,device_id,expires_at) values($1,$2,$3,$4,now()+interval '1 day')",
      [authSession, subject, deletedOwner.userId, deleted.deviceId],
    );
    const attempt = randomUUID();
    const {
      rows: [catalog],
    } = await source.query(
      'select c.id as challenge,c.level_id,v.id as venue from justgo.challenges c cross join justgo.venues v limit 1',
    );
    for (const user of [deletedOwner.userId, erasedOwner.userId]) {
      await source.query(
        "insert into justgo.attempts(user_id,id,venue_id,challenge_id,level_id,started_at,activity_date,start_time_zone) values($1,$2,$3,$4,$5,now(),'2026-10-28','UTC')",
        [user, attempt, catalog.venue, catalog.challenge, catalog.level_id],
      );
      await source.query(
        'insert into justgo.journal_versions(user_id,version_id,attempt_id,parents,feeling_scale_version,reflection) values($1,$2,$3,\'{}\',1,\'{"text":"synthetic recovery fixture"}\')',
        [user, randomUUID(), attempt],
      );
    }
    step = 'encrypted snapshot';
    const key = join(directory, 'owner-key.txt');
    const generated = spawnSync('age-keygen', ['-o', key], {
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    if (generated.status !== 0) throw new Error('age key generation failed');
    const publicKey = spawnSync('age-keygen', ['-y', key], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    if (publicKey.status !== 0) throw new Error('age recipient failed');
    const recipient = publicKey.stdout.trim();
    const backupConnection = {
      ...sourceConfig,
      user: 'justgo_backup',
      password,
      options: '-c default_transaction_read_only=on',
    };
    const backup = new Client(backupConnection);
    clients.push(backup);
    await backup.connect();
    step = 'backup privilege verification';
    await verifyBackupRole(backup);
    // Exercise actual catalog ACLs using only this rehearsal's owned database.
    // Both drift checks must reject before any fixture plaintext is exported.
    step = 'backup MAINTAIN rejection';
    try {
      await source.query(
        'grant maintain on table justgo.attempts to justgo_backup',
      );
      await assert.rejects(verifyBackupRole(backup), {
        message: 'Backup role privileges are not restricted',
      });
    } finally {
      await source.query(
        'revoke maintain on table justgo.attempts from justgo_backup',
      );
    }
    await verifyBackupRole(backup);
    step = 'backup inherited ownership rejection';
    try {
      await source.query(
        "create function justgo.backup_ownership_probe() returns integer language sql security invoker as 'select 1'",
      );
      await source.query(
        'alter function justgo.backup_ownership_probe() owner to pg_read_all_data',
      );
      // Ownership includes ALTER/DROP even with SET FALSE. Never invoke the probe.
      await assert.rejects(verifyBackupRole(backup), {
        message: 'Backup role privileges are not restricted',
      });
    } finally {
      await source.query(
        'drop function if exists justgo.backup_ownership_probe()',
      );
    }
    step = 'backup cron history policy verification';
    // This is a synthetic policy and fixture, never a hosted connection. It
    // exercises the same approved source scope and policy flow as the real job.
    const policyRaw = JSON.stringify({
      version: 1,
      approvalReference: 'synthetic-cron-history-delete-rehearsal',
      accountId: 'a'.repeat(32),
      bucket: 'justgo-test',
      environment: 'staging',
      jurisdiction: 'default',
      backupDays: 7,
      ledgerDays: 7,
      lockDays: 7,
      ageRecipient: recipient,
      sourceHost: 'db.gcjmvtsisivxxorstvkb.supabase.co',
      sourceDatabase: 'postgres',
      sourceProjectRef: 'gcjmvtsisivxxorstvkb',
      allowCronJobRunDetailsDelete: true,
    });
    const backupPolicy = readPolicy(
      policyRaw,
      createHash('sha256').update(policyRaw).digest('hex'),
    );
    // Removing the provider grant later must not break an opted-in backup.
    await verifyBackupRole(backup, backupPolicy);
    await source.query(`create schema cron;
      create table cron.job_run_details(id bigint primary key);
      create table cron.other_job_run_details(id bigint primary key);
      grant delete on table cron.job_run_details to public`);
    await assert.rejects(verifyBackupRole(backup), {
      message: 'Backup role privileges are not restricted',
    });
    await verifyBackupRole(backup, backupPolicy);
    for (const privilege of [
      'INSERT',
      'UPDATE',
      'TRUNCATE',
      'REFERENCES',
      'TRIGGER',
      'MAINTAIN',
    ]) {
      try {
        await source.query(
          `grant ${privilege} on table cron.job_run_details to justgo_backup`,
        );
        await assert.rejects(verifyBackupRole(backup, backupPolicy), {
          message: 'Backup role privileges are not restricted',
        });
      } finally {
        await source.query(
          `revoke ${privilege} on table cron.job_run_details from justgo_backup`,
        );
      }
    }
    try {
      await source.query(
        'grant delete on table cron.other_job_run_details to justgo_backup',
      );
      await assert.rejects(verifyBackupRole(backup, backupPolicy), {
        message: 'Backup role privileges are not restricted',
      });
    } finally {
      await source.query(
        'revoke delete on table cron.other_job_run_details from justgo_backup',
      );
    }
    await verifyBackupRole(backup, backupPolicy);
    step = 'encrypted snapshot';
    const databasePath = join(directory, 'database.age'),
      ledgerPath = join(directory, 'ledger.age');
    const shared = {
      client: backup,
      connection: backupConnection,
      recipient,
      migrationsDirectory: migrations,
      pgBin,
      ageBin,
      sourceSha: 'a'.repeat(40),
      source: 'synthetic.local/justgo_test',
      policy: backupPolicy,
    };
    const databaseMetadata = await encryptSnapshot({
      ...shared,
      kind: 'database',
      destination: databasePath,
    });
    // All application/provider writers here are this one process. Record the fence
    // only after mutations settle; no fabricated production current-ledger claim.
    step = 'post-snapshot deletion';
    const newer = proposal();
    await identity.bootstrap(newer);
    await new DeleteAccountService(identity).delete(newer.sessionToken);
    await new DeleteAccountService(identity).delete(deleted.sessionToken);
    await new DeleteDataService(identity).delete(erased.sessionToken, 0);
    await source.query(
      'update justgo.recovery_credentials set revoked_at=now() where user_id=$1',
      [revokedOwner.userId],
    );
    const writesFencedAt = new Date().toISOString();
    const ledgerMetadata = await encryptSnapshot({
      ...shared,
      kind: 'ledger',
      destination: ledgerPath,
    });
    const evidencePath = join(directory, 'evidence.json');
    const databaseArtifact = await artifactMetadata(databasePath),
      ledgerArtifact = await artifactMetadata(ledgerPath);
    await writeFile(
      evidencePath,
      JSON.stringify({
        version: 1,
        approvalReference: 'synthetic-local-rehearsal',
        source: shared.source,
        databaseSha256: databaseArtifact.sha256,
        databaseCapturedAt: databaseMetadata.capturedAt,
        ledgerSha256: ledgerArtifact.sha256,
        migrationDigest: ledgerMetadata.migrationDigest,
        writesFencedAt,
        currentLedgerConfirmedAt: new Date().toISOString(),
        invalidateAllSessions: true,
      }),
      { mode: 0o600 },
    );
    step = 'restore and reconciliation';
    const targetUrl = new URL(adminUrl);
    targetUrl.pathname = `/${targetName}`;
    const restoreEnv = {
      JUSTGO_RESTORE_DATABASE_URL: targetUrl.href,
      RECOVERY_EVIDENCE_FILE: evidencePath,
      RECOVERY_DATABASE_FILE: databasePath,
      RECOVERY_LEDGER_FILE: ledgerPath,
      RECOVERY_OFFLINE_KEY_FILE: key,
      JUSTGO_PG_BIN: pgBin,
      AGE_BIN: ageBin,
    };
    let beforeHookAwaited = false,
      afterHookAwaited = false;
    const result = await restoreLocal(restoreEnv, {
      preserveOwnership: true,
      beforeReconcile: async ({ client }) => {
        const ownership = await client.query(`select
          (select pg_get_userbyid(nspowner) from pg_namespace where nspname='justgo') as schema_owner,
          (select pg_get_userbyid(relowner) from pg_class where oid='justgo.users'::regclass) as table_owner,
          has_table_privilege('justgo_runtime','justgo.users','SELECT') as runtime_read,
          has_schema_privilege('justgo_runtime','justgo','CREATE') as runtime_create`);
        assert.deepEqual(ownership.rows[0], {
          schema_owner: 'justgo_migrator',
          table_owner: 'justgo_migrator',
          runtime_read: true,
          runtime_create: false,
        });
        const reviewed = await reviewedAccess(source);
        assert.deepEqual(await reviewedAccess(client), reviewed);
        for (const drift of [
          'alter policy owner_read on justgo.users using (true)',
          'alter policy owner_read on justgo.users to public',
          'grant delete on justgo.users to justgo_runtime',
          'drop trigger data_epoch_never_decreases on justgo.users',
          'alter table justgo.users disable trigger data_epoch_never_decreases',
          'create or replace trigger data_epoch_never_decreases after update on justgo.users for each row when (false) execute function justgo.reject_data_epoch_decrease()',
          'create or replace trigger data_epoch_never_decreases before update on justgo.users for each row when (new.data_epoch < old.data_epoch) execute function justgo.reject_data_epoch_decrease()',
          'create or replace trigger data_epoch_never_decreases after insert on justgo.users for each row execute function justgo.reject_data_epoch_decrease()',
          "create or replace function justgo.reject_data_epoch_decrease() returns trigger language plpgsql set search_path = '' as $$ begin return new; end $$",
        ])
          assert.notDeepEqual(await reviewedAccess(client, drift), reviewed);
        console.log(
          JSON.stringify({
            event: 'local_recovery_access_matches',
            objects: reviewed.objects.length,
            policies: reviewed.objects.filter(({ kind }) => kind === 'policy')
              .length,
          }),
        );
        const { rows } = await client.query(
          `select (select count(*)::int from auth.sessions) as sessions,
          (select data_epoch from justgo.users where id=$1) as epoch,
          (select count(*)::int from justgo.attempts) as attempts,
          (select count(*)::int from justgo.journal_versions where reflection->>'text'='synthetic recovery fixture') as reflections`,
          [erasedOwner.userId],
        );
        assert.deepEqual(rows[0], {
          sessions: 1,
          epoch: 0,
          attempts: 2,
          reflections: 2,
        });
        console.log(
          JSON.stringify({
            event: 'local_recovery_writing_present',
            attempts: rows[0].attempts,
            reflections: rows[0].reflections,
          }),
        );
        await client.query('select pg_sleep(0.01)');
        beforeHookAwaited = true;
      },
      afterReconcile: async ({ client, result: closedResult }) => {
        assert.equal(beforeHookAwaited, true);
        assert.equal(closedResult.writersMayOpen, false);
        assert.equal(Object.isFrozen(closedResult), true);
        const { rows } = await client.query(
          'select (select count(*)::int from auth.sessions) as sessions, (select data_epoch from justgo.users where id=$1) as epoch',
          [erasedOwner.userId],
        );
        assert.deepEqual(rows[0], { sessions: 0, epoch: 1 });
        await client.query('select pg_sleep(0.01)');
        afterHookAwaited = true;
      },
    });
    assert.equal(beforeHookAwaited && afterHookAwaited, true);
    assert.equal(result.writersMayOpen, false);
    step = 'closed-target acceptance failure';
    await createOwnedDatabase(rejectedName);
    const rejectedUrl = new URL(targetUrl);
    rejectedUrl.pathname = `/${rejectedName}`;
    let rejectionHookEntered = false,
      rejectedAfterEntered = false;
    const privateDiagnostic = 'synthetic private diagnostic must not escape';
    const rejected = await capturedOutput(() =>
      restoreLocal(
        { ...restoreEnv, JUSTGO_RESTORE_DATABASE_URL: rejectedUrl.href },
        {
          beforeReconcile: async () => {
            rejectionHookEntered = true;
            throw new Error(privateDiagnostic);
          },
          afterReconcile: async () => {
            rejectedAfterEntered = true;
          },
        },
      ),
    );
    assert.equal(
      rejected.error?.message,
      'Local restore failed; target remains isolated and writers closed',
    );
    assert.equal(
      inspect(rejected.error, { depth: Infinity }).includes(privateDiagnostic),
      false,
    );
    assert.equal(rejected.output.join('').includes(privateDiagnostic), false);
    assert.equal(rejectionHookEntered, true);
    assert.equal(rejectedAfterEntered, false);
    step = 'revoked proof assertions';
    const target = new Client({ ...sourceConfig, database: targetName });
    clients.push(target);
    await target.connect();
    const restoredPool = new Pool({
      ...sourceConfig,
      database: targetName,
      user: 'justgo_runtime',
      password: decodeURIComponent(runtime.password),
      max: 1,
    });
    pools.push(restoredPool);
    const restoredIdentity = new IdentityService(drizzle(restoredPool), {
      rateKey: secret(),
    });
    await assert.rejects(
      restoredIdentity.bootstrap(
        { ...proposal(), credential: deleted.credential },
        false,
      ),
      (error) => error.code === 'CREDENTIAL_REJECTED',
    );
    await assert.rejects(
      restoredIdentity.bootstrap(
        { ...proposal(), credential: revoked.credential },
        false,
      ),
      (error) => error.code === 'CREDENTIAL_REJECTED',
    );
    await assert.rejects(
      restoredIdentity.bootstrap(
        { ...proposal(), credential: newer.credential },
        false,
      ),
      (error) => error.code === 'CREDENTIAL_REJECTED',
    );
    await assert.rejects(restoredIdentity.me(deleted.sessionToken));
    await assert.rejects(
      restoredIdentity.me(erased.sessionToken),
      (error) => error.code === 'SESSION_REVOKED',
    );
    const {
      rows: [state],
    } = await target.query(
      `select
      (select count(*)::int from justgo.attempts) as attempts,
      (select count(*)::int from justgo.journal_versions) as versions,
      (select count(*)::int from auth.users) as auth_users,
      (select count(*)::int from auth.sessions) as auth_sessions,
      (select data_epoch from justgo.users where id=$1) as epoch,
      (select count(*)::int from justgo.deleted_completion_ids where user_id=$1) as tombstones`,
      [erasedOwner.userId],
    );
    assert.deepEqual(state, {
      attempts: 0,
      versions: 0,
      auth_users: 0,
      auth_sessions: 0,
      epoch: 1,
      tombstones: 1,
    });
    // Replaying exactly the ledger is idempotent and preserves the epoch.
    const { reconcileLedger } = await import('./recovery.mjs');
    const decrypted = spawnSync(
      ageBin,
      ['--decrypt', '--identity', key, ledgerPath],
      {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 ** 2,
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    );
    if (decrypted.status !== 0) throw new Error('Ledger decryption failed');
    await target.query('begin');
    await reconcileLedger(target, JSON.parse(decrypted.stdout));
    await target.query('commit');
  } catch (error) {
    failure = new Error(
      error instanceof Error && error.message === rehearsalLocked
        ? `Recovery rehearsal failed during ${step}: ${rehearsalLocked}`
        : `Recovery rehearsal failed during ${step}`,
    );
  } finally {
    await cleanupRehearsal(
      { pools, clients, ownedDatabases, ownsRole, admin, directory },
      failure,
    );
  }
  console.log(
    'Encrypted local app/Auth restore with preserved owners, restored writing before replay, deletion replay, epoch fencing, revoked proofs and idempotency passed. Synthetic Auth tables are not hosted provider acceptance.',
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  rehearse().catch((error) => {
    console.error(
      error.message.startsWith('Recovery rehearsal failed during ') ||
        error.message === 'Recovery rehearsal cleanup incomplete'
        ? error.message
        : 'Recovery rehearsal setup failed',
    );
    process.exitCode = 1;
  });
