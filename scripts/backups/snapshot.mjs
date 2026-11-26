import { spawn } from 'node:child_process';
import { createWriteStream, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pgEnvironment } from './configuration.mjs';
import { verifyBackupRole } from './backup-role.mjs';

export { verifyBackupRole } from './backup-role.mjs';

// Complete identity states preserve missing-session/cancelled-transfer evidence too.
// No attempt, private journal version or reflection content belongs in the ledger.
export const ledgerTables = Object.freeze({
  users:
    'id,created_at,deleted_at,deletion_session_digest,data_epoch,data_deleted_at',
  recovery_credentials: 'id,user_id,digest,kind,created_at,revoked_at',
  devices: 'id,user_id,created_at,revoked_at',
  device_sessions:
    'id,user_id,device_id,digest,created_at,expires_at,revoked_at,rotated_to',
  device_transfers:
    'id,user_id,credential_digest,cancelled_at,redeemed_at,expires_at',
  // Replayed so a guest that linked a provider after the dump stays an account.
  managed_auth_accounts: 'auth_user_id,user_id,guest',
  managed_auth_sessions:
    'id,auth_user_id,user_id,device_id,expires_at,revoked_at',
  managed_auth_deletions: 'user_id,auth_user_id,requested_at,completed_at',
  deleted_completion_ids: 'user_id,attempt_id',
  // Replayed so an owner binding or a refund after the dump survives a restore,
  // with the signing time that keeps an older Apple answer from undoing it.
  app_store_subscriptions:
    'original_transaction_id,user_id,product_id,environment,expires_at,revoked_at,latest_transaction_id,app_account_token,signed_at,trial,auto_renew',
});
export const dumpOnlyTables = Object.freeze([
  'identity_rate_buckets',
  'levels',
  'venues',
  'challenges',
  'venue_cards',
  'attempts',
  'attempt_patch_receipts',
  'journal_versions',
  'billing_events',
]);
export const dumpOnlyLedgerColumns = Object.freeze({
  users: 'analytics_restricted_at',
  // The repair job's last check only schedules work. A restore that loses it rechecks with Apple.
  app_store_subscriptions: 'checked_at',
  device_transfers:
    'code_digest,claim_digest,device_id,session_id,session_digest,verification,verification_attempts,created_at,approved_at',
});
// The migration that created each ledger table, and each ledger column added
// later. A backup of an older hosted prefix captures only what that prefix
// created, and a restore replays exactly that set (#616).
export const ledgerTableSince = Object.freeze({
  users: '0001_identity',
  recovery_credentials: '0001_identity',
  devices: '0001_identity',
  device_sessions: '0001_identity',
  device_transfers: '0001_identity',
  managed_auth_accounts: '0021_managed_accounts_and_sync',
  managed_auth_sessions: '0021_managed_accounts_and_sync',
  managed_auth_deletions: '0023_managed_auth_deletion_cleanup',
  deleted_completion_ids: '0021_managed_accounts_and_sync',
  app_store_subscriptions: '0027_billing_tables',
});
export const ledgerColumnSince = Object.freeze({
  'users.deletion_session_digest': '0014_account_deletion',
  'users.data_epoch': '0021_managed_accounts_and_sync',
  'users.data_deleted_at': '0021_managed_accounts_and_sync',
  'managed_auth_accounts.guest': '0030_guest_accounts',
  'app_store_subscriptions.signed_at': '0029_billing_answer_order',
  'app_store_subscriptions.trial': '0031_billing_renewal_state',
  'app_store_subscriptions.auto_renew': '0031_billing_renewal_state',
});
// The oldest source history a backup accepts: the hosted database's history
// when #616 was fixed. The restore's deletion and epoch reconciliation is
// proven only from here, by recovery-ledger-prefix.integration.test.ts.
export const oldestBackupPrefix = '0026_challenge_additions';
const defaultMigrations = fileURLToPath(
  new URL('../../apps/api/drizzle/', import.meta.url),
);
/** The checked-out journal, each entry as the row Drizzle writes for it. */
export function reviewedMigrations(directory = defaultMigrations) {
  const registry = JSON.parse(
    readFileSync(join(directory, 'meta/_journal.json'), 'utf8'),
  );
  const entries = registry.entries.map((entry) => {
    if (
      !/^\d{4}_[a-z0-9_]+$/.test(entry.tag) ||
      !Number.isSafeInteger(entry.when)
    )
      throw new Error('Invalid migration registry');
    return {
      tag: entry.tag,
      hash: createHash('sha256')
        .update(readFileSync(join(directory, `${entry.tag}.sql`)))
        .digest('hex'),
      created_at: String(entry.when),
    };
  });
  if (!entries.length) throw new Error('Invalid migration registry');
  return entries;
}
/** The applied prefix's tag position, or a refusal for anything unreplayable. */
function prefixIndex(entries, tag) {
  const index = entries.findIndex((entry) => entry.tag === tag);
  if (
    typeof tag !== 'string' ||
    index < entries.findIndex((entry) => entry.tag === oldestBackupPrefix)
  )
    throw new Error('Unreviewed migration prefix');
  return index;
}
/** The digest of the rows a source at this prefix holds. It matches the release guard's history digest. */
export function migrationPrefixDigest(tag, directory) {
  const entries = reviewedMigrations(directory);
  return createHash('sha256')
    .update(
      JSON.stringify(
        entries
          .slice(0, prefixIndex(entries, tag) + 1)
          .map(({ hash, created_at }) => ({ hash, created_at })),
      ),
    )
    .digest('hex');
}
/** The ledger tables and columns that exist once this prefix has run. */
export function ledgerTablesThrough(tag, directory) {
  const entries = reviewedMigrations(directory);
  const position = entries.findIndex((entry) => entry.tag === tag);
  if (position < 0) throw new Error('Unreviewed migration prefix');
  const applied = (since) =>
    entries.findIndex((entry) => entry.tag === since) <= position;
  return Object.fromEntries(
    Object.entries(ledgerTables)
      .filter(([name]) => applied(ledgerTableSince[name]))
      .map(([name, columns]) => [
        name,
        columns
          .split(',')
          .filter((column) => {
            const since = ledgerColumnSince[`${name}.${column}`];
            return since === undefined || applied(since);
          })
          .join(','),
      ]),
  );
}
/**
 * Accepts a source whose history is the reviewed journal or a strict prefix of
 * it from oldestBackupPrefix on: the same rows in the same order with nothing
 * extra. Returns the last applied tag and the digest of the applied rows.
 */
export async function verifyMigrationRegistry(client, directory) {
  const entries = reviewedMigrations(directory);
  const { rows } = await client.query(
    'select hash,created_at::text from drizzle.__drizzle_migrations order by created_at,id',
  );
  const applied = entries
    .slice(0, rows.length)
    .map(({ hash, created_at }) => ({ hash, created_at }));
  const oldest = entries.findIndex((entry) => entry.tag === oldestBackupPrefix);
  if (
    oldest < 0 ||
    rows.length <= oldest ||
    rows.length > entries.length ||
    JSON.stringify(rows) !== JSON.stringify(applied)
  )
    throw new Error('Backup source migrations differ from reviewed source');
  return {
    migrationTag: entries[rows.length - 1].tag,
    migrationDigest: createHash('sha256')
      .update(JSON.stringify(applied))
      .digest('hex'),
  };
}
export async function captureLedger(client, metadata) {
  const tables = {};
  for (const [name, columns] of Object.entries(
    ledgerTablesThrough(metadata.migrationTag),
  )) {
    tables[name] = (
      await client.query(`select ${columns} from justgo.${name}`)
    ).rows;
  }
  // Supabase Auth schema drift is fail-closed. Revocation reconciliation also
  // invalidates every restored Auth session and refresh token before acceptance.
  tables.auth_users = (await client.query('select id from auth.users')).rows;
  tables.auth_sessions = (
    await client.query('select id,user_id,not_after from auth.sessions')
  ).rows;
  tables.auth_refresh_tokens = (
    await client.query(
      'select id::text,user_id,session_id,revoked from auth.refresh_tokens',
    )
  ).rows;
  const ledger = {
    format: 'justgo-recovery-ledger',
    version: 1,
    ...metadata,
    tables,
  };
  const encoded = JSON.stringify(ledger);
  if (Buffer.byteLength(encoded) > 64 * 1024 ** 2)
    throw new Error('Ledger exceeds reviewed bound');
  return encoded;
}
function completed(child) {
  return new Promise((resolve, reject) => {
    child.once('error', () => reject(new Error('Backup subprocess failed')));
    child.once('close', (code) =>
      code === 0 ? resolve() : reject(new Error('Backup subprocess failed')),
    );
  });
}
/** Plaintext goes only through pipes; stderr is discarded, never copied to CI. */
export async function encryptSnapshot({
  kind,
  client,
  connection,
  rootCert,
  recipient,
  destination,
  migrationsDirectory,
  pgBin = '',
  ageBin = 'age',
  sourceSha,
  source,
  policy,
}) {
  await client.query('begin isolation level repeatable read read only');
  let dump, age;
  let timer;
  const tasks = [];
  const observe = (promise) => {
    promise.catch(() => {});
    tasks.push(promise);
    return promise;
  };
  try {
    await verifyBackupRole(client, policy);
    const { migrationTag, migrationDigest } = await verifyMigrationRegistry(
      client,
      migrationsDirectory,
    );
    const {
      rows: [snapshot],
    } = await client.query(
      'select pg_export_snapshot() as id,transaction_timestamp() as captured_at',
    );
    const metadata = {
      capturedAt: new Date(snapshot.captured_at).toISOString(),
      migrationTag,
      migrationDigest,
      sourceSha,
      source,
    };
    age = spawn(ageBin, ['--encrypt', '--recipient', recipient], {
      stdio: ['pipe', 'pipe', 'ignore'],
      env: { PATH: process.env.PATH },
    });
    const ageDone = observe(completed(age));
    timer = setTimeout(() => {
      dump?.kill('SIGKILL');
      age.kill('SIGKILL');
    }, 600000);
    const output = observe(
      pipeline(
        age.stdout,
        createWriteStream(destination, { mode: 0o600, flags: 'wx' }),
      ),
    );
    if (kind === 'database') {
      dump = spawn(
        pgBin ? join(pgBin, 'pg_dump') : 'pg_dump',
        [
          '--format=custom',
          '--no-owner',
          '--schema=justgo',
          '--schema=auth',
          '--schema=drizzle',
          '--snapshot',
          snapshot.id,
          '--lock-wait-timeout=10000',
          '--no-password',
        ],
        {
          stdio: ['ignore', 'pipe', 'ignore'],
          env: pgEnvironment(connection, rootCert),
        },
      );
      await Promise.all([
        observe(completed(dump)),
        ageDone,
        output,
        observe(pipeline(dump.stdout, age.stdin)),
      ]);
    } else {
      const encoded = await captureLedger(client, metadata);
      await Promise.all([
        ageDone,
        output,
        observe(pipeline(Readable.from([encoded]), age.stdin)),
      ]);
    }
    await client.query('commit');
    return metadata;
  } catch {
    dump?.kill('SIGKILL');
    age?.kill('SIGKILL');
    await Promise.allSettled(tasks);
    await client.query('rollback').catch(() => {});
    throw new Error('Encrypted snapshot failed');
  } finally {
    clearTimeout(timer);
  }
}
