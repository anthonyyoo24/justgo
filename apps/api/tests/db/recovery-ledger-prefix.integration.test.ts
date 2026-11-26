import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { localTestDatabaseUrl } from '../../scripts/local-test-database.js';
import {
  captureLedger,
  ledgerTables,
  ledgerTablesThrough,
  oldestBackupPrefix,
  reviewedMigrations,
  verifyMigrationRegistry,
} from '../../../../scripts/backups/snapshot.mjs';
import {
  reconcileLedger,
  validateRecovery,
} from '../../../../scripts/backups/recovery.mjs';

// A hosted database can lag the reviewed journal (#616). This applies the
// journal one migration at a time to a disposable loopback database and, at
// each prefix a backup accepts, proves that the backup captures exactly the
// ledger that prefix created and that a restore of an older dump replays it.
const adminUrl = localTestDatabaseUrl(
  process.env.JUSTGO_TEST_ADMIN_DATABASE_URL,
);
if (adminUrl.username !== 'postgres' || process.env.DATABASE_SSL !== 'disable')
  throw new Error(
    'Recovery ledger fixtures require the isolated postgres operator',
  );
const database = `justgo_prefix_${randomBytes(6).toString('hex')}`;
const migrations = fileURLToPath(new URL('../../drizzle/', import.meta.url));
const journal = reviewedMigrations(migrations);
const oldest = journal.findIndex(({ tag }) => tag === oldestBackupPrefix);
const admin = new Client({ connectionString: adminUrl.href, ssl: false });
let client: Client;

const hex = () => randomBytes(32).toString('hex');
const old = "now() - interval '90 days'";
const run = (sql: string, values: unknown[] = []) => client.query(sql, values);
const exists = async (sql: string, values: unknown[]) =>
  (
    await client.query<{ found: boolean }>(
      `select exists(${sql}) as found`,
      values,
    )
  ).rows[0]!.found;

/** Every ledger column the database holds, in ledger order. */
async function catalogLedger() {
  const { rows } = await client.query<{
    table_name: string;
    column_name: string;
  }>(
    "select table_name,column_name from information_schema.columns where table_schema='justgo'",
  );
  const present = new Set(
    rows.map(({ table_name, column_name }) => `${table_name}.${column_name}`),
  );
  return Object.fromEntries(
    Object.entries(ledgerTables)
      .map(([name, columns]) => [
        name,
        columns
          .split(',')
          .filter((column) => present.has(`${name}.${column}`))
          .join(','),
      ])
      .filter(([, columns]) => columns),
  );
}

/** Seeds the state the older dump holds, then the tombstones written after it. */
function fixture(guests: boolean, subscriptions: boolean) {
  const [deleted, live, device, session, credential, transfer] = Array.from(
    { length: 6 },
    () => randomUUID(),
  );
  const [deletedSubject, liveSubject, managedSession, completion] = Array.from(
    { length: 4 },
    () => randomUUID(),
  );
  // Two guest accounts: one holds a purchase, the other signs in.
  const [guestHolder, guestHolderSubject, linkingGuest, linkingGuestSubject] =
    Array.from({ length: 4 }, () => randomUUID());
  const purchase = '2000000000000001',
    deletedPurchase = '2000000000000002';
  const receipt = hex();
  const digest = hex();
  const seed = async () => {
    await run('insert into justgo.users(id) values($1),($2),($3),($4)', [
      deleted,
      live,
      guestHolder,
      linkingGuest,
    ]);
    if (guests)
      await run(
        'insert into justgo.managed_auth_accounts(auth_user_id,user_id,guest) values($1,$2,true),($3,$4,true)',
        [guestHolderSubject, guestHolder, linkingGuestSubject, linkingGuest],
      );
    await run('insert into justgo.devices(id,user_id) values($1,$2)', [
      device,
      live,
    ]);
    await run(
      "insert into justgo.device_sessions(id,user_id,device_id,digest,expires_at) values($1,$2,$3,$4,now()+interval '1 day')",
      [session, live, device, hex()],
    );
    await run(
      "insert into justgo.recovery_credentials(id,user_id,digest,kind) values($1,$2,$3,'key')",
      [credential, live, digest],
    );
    await run(
      `insert into justgo.device_transfers(id,code_digest,claim_digest,user_id,device_id,session_id,session_digest,credential_digest,verification,expires_at)
       values($1,$2,$3,$4,$5,$6,$7,$8,$9,now()-interval '89 days')`,
      [transfer, hex(), hex(), live, device, randomUUID(), hex(), hex(), hex()],
    );
    await run(
      'insert into justgo.managed_auth_accounts(auth_user_id,user_id) values($1,$2)',
      [liveSubject, live],
    );
    await run(
      "insert into justgo.managed_auth_sessions(id,auth_user_id,user_id,device_id,expires_at) values($1,$2,$3,$4,now()+interval '1 day')",
      [managedSession, liveSubject, live, device],
    );
    if (subscriptions)
      await run(
        "insert into justgo.app_store_subscriptions(original_transaction_id,user_id,product_id,environment,expires_at,latest_transaction_id) values($1,$2,'justgo.monthly','Sandbox',now(),$1)",
        [purchase, guestHolder],
      );
  };
  const tombstones: Record<
    string,
    { write: () => Promise<unknown>; holds: () => Promise<boolean> }
  > = {
    users: {
      write: () =>
        run(
          `update justgo.users set deleted_at=${old},deletion_session_digest=$2,data_epoch=1,data_deleted_at=${old} where id=$1`,
          [deleted, receipt],
        ),
      holds: () =>
        exists(
          'select 1 from justgo.users where id=$1 and deleted_at is not null and deletion_session_digest=$2 and data_epoch=1',
          [deleted, receipt],
        ),
    },
    recovery_credentials: {
      write: () =>
        run(
          `update justgo.recovery_credentials set revoked_at=${old} where id=$1`,
          [credential],
        ),
      holds: () =>
        exists(
          'select 1 from justgo.recovery_credentials where id=$1 and user_id=$2 and digest=$3 and revoked_at is not null',
          [credential, live, digest],
        ),
    },
    devices: {
      write: () =>
        run(`update justgo.devices set revoked_at=${old} where id=$1`, [
          device,
        ]),
      holds: () =>
        exists(
          'select 1 from justgo.devices where id=$1 and revoked_at is not null',
          [device],
        ),
    },
    device_sessions: {
      write: () =>
        run(`update justgo.device_sessions set revoked_at=${old} where id=$1`, [
          session,
        ]),
      holds: () =>
        exists(
          'select 1 from justgo.device_sessions where id=$1 and revoked_at is not null',
          [session],
        ),
    },
    device_transfers: {
      write: () =>
        run(
          `update justgo.device_transfers set approved_at=${old},redeemed_at=${old} where id=$1`,
          [transfer],
        ),
      holds: () =>
        exists(
          'select 1 from justgo.device_transfers where id=$1 and (redeemed_at is not null or cancelled_at is not null)',
          [transfer],
        ),
    },
    managed_auth_accounts: {
      write: async () => {
        await run(
          'insert into justgo.managed_auth_accounts(auth_user_id,user_id) values($1,$2)',
          [deletedSubject, deleted],
        );
        if (guests)
          await run(
            'update justgo.managed_auth_accounts set guest=false where auth_user_id=$1',
            [linkingGuestSubject],
          );
      },
      holds: async () =>
        (await exists(
          'select 1 from justgo.managed_auth_accounts where auth_user_id=$1 and user_id=$2',
          [deletedSubject, deleted],
        )) &&
        (!guests ||
          (await exists(
            'select 1 from justgo.managed_auth_accounts where auth_user_id=$1 and not guest',
            [linkingGuestSubject],
          ))),
    },
    managed_auth_sessions: {
      write: () =>
        run(
          `update justgo.managed_auth_sessions set revoked_at=${old} where id=$1`,
          [managedSession],
        ),
      holds: () =>
        exists(
          'select 1 from justgo.managed_auth_sessions where id=$1 and revoked_at is not null',
          [managedSession],
        ),
    },
    managed_auth_deletions: {
      write: () =>
        run(
          `insert into justgo.managed_auth_deletions(user_id,auth_user_id,requested_at,completed_at) values($1,$2,${old},${old})`,
          [deleted, deletedSubject],
        ),
      holds: () =>
        exists(
          'select 1 from justgo.managed_auth_deletions where user_id=$1 and auth_user_id=$2',
          [deleted, deletedSubject],
        ),
    },
    deleted_completion_ids: {
      write: () =>
        run(
          'insert into justgo.deleted_completion_ids(user_id,attempt_id) values($1,$2)',
          [live, completion],
        ),
      holds: () =>
        exists(
          'select 1 from justgo.deleted_completion_ids where user_id=$1 and attempt_id=$2',
          [live, completion],
        ),
    },
  };
  if (subscriptions)
    // Before guests an owner never changed, so the newer ledger only refunds.
    // With guests it also moves the purchase away from the guest.
    tombstones.app_store_subscriptions = {
      write: async () => {
        await run(
          `update justgo.app_store_subscriptions set ${guests ? 'user_id=$2,' : ''}revoked_at=${old} where original_transaction_id=$1`,
          guests ? [purchase, live] : [purchase],
        );
        await run(
          "insert into justgo.app_store_subscriptions(original_transaction_id,user_id,product_id,environment,expires_at,latest_transaction_id) values($1,$2,'justgo.monthly','Sandbox',now(),$1)",
          [deletedPurchase, deleted],
        );
      },
      holds: async () =>
        (await exists(
          'select 1 from justgo.app_store_subscriptions where original_transaction_id=$1 and user_id=$2 and revoked_at is not null',
          [purchase, guests ? live : guestHolder],
        )) &&
        exists(
          'select 1 from justgo.app_store_subscriptions where original_transaction_id=$1 and user_id=$2',
          [deletedPurchase, deleted],
        ),
    };
  const holding = async () => {
    const result: Record<string, boolean> = {};
    for (const [name, tombstone] of Object.entries(tombstones))
      result[name] = await tombstone.holds();
    return result;
  };
  return { seed, tombstones, holding };
}

beforeAll(async () => {
  await admin.connect();
  await admin.query(`create database ${database} template template0`);
  const target = new URL(adminUrl);
  target.pathname = `/${database}`;
  client = new Client({ connectionString: target.href, ssl: false });
  await client.connect();
  await client.query(`create schema justgo authorization justgo_migrator;
    create schema drizzle authorization justgo_migrator;
    grant create on database ${database} to justgo_migrator;
    revoke create on schema public from public;
    grant usage on schema justgo to justgo_runtime;
    create schema auth;
    create table auth.users(id uuid primary key);
    create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id) on delete cascade,not_after timestamptz);
    create table auth.refresh_tokens(id bigint primary key,user_id uuid references auth.users(id) on delete cascade,session_id uuid references auth.sessions(id) on delete cascade,revoked boolean);
    set role justgo_migrator;
    create table drizzle.__drizzle_migrations (id serial primary key,hash text not null,created_at bigint);
    reset role`);
});
afterAll(async () => {
  await client?.end();
  await admin.query(`drop database if exists ${database} with(force)`);
  await admin.end();
});

it('captures and replays exactly the ledger each accepted migration prefix created (#616)', async () => {
  expect(oldest).toBeGreaterThanOrEqual(0);
  const replayed: string[] = [];
  for (const [index, entry] of journal.entries()) {
    await client.query('set role justgo_migrator');
    await client.query(readFileSync(`${migrations}/${entry.tag}.sql`, 'utf8'));
    await client.query(
      'insert into drizzle.__drizzle_migrations(hash,created_at) values($1,$2)',
      [entry.hash, entry.created_at],
    );
    await client.query('reset role');
    expect(await catalogLedger(), entry.tag).toEqual(
      ledgerTablesThrough(entry.tag, migrations),
    );
    if (index < oldest) {
      await expect(
        verifyMigrationRegistry(client, migrations),
        entry.tag,
      ).rejects.toThrow(/migrations differ/);
      continue;
    }
    const registry = await verifyMigrationRegistry(client, migrations);
    expect(registry.migrationTag).toBe(entry.tag);
    const tables = ledgerTablesThrough(entry.tag, migrations);
    const { seed, tombstones, holding } = fixture(
      tables.managed_auth_accounts!.split(',').includes('guest'),
      Object.hasOwn(tables, 'app_store_subscriptions'),
    );
    expect(Object.keys(tombstones).sort(), entry.tag).toEqual(
      Object.keys(tables).sort(),
    );
    const none = Object.fromEntries(
      Object.keys(tombstones).map((name) => [name, false]),
    );
    const all = Object.fromEntries(
      Object.keys(tombstones).map((name) => [name, true]),
    );
    await client.query('begin');
    try {
      await seed();
      await client.query('savepoint dump');
      for (const tombstone of Object.values(tombstones))
        await tombstone.write();
      const capturedAt = new Date().toISOString();
      const encoded = await captureLedger(client, {
        capturedAt,
        source: 'synthetic/prefix',
        sourceSha: 'd'.repeat(40),
        ...registry,
      });
      // Restoring the older dump loses every tombstone written after it.
      await client.query('rollback to savepoint dump');
      expect(await holding(), entry.tag).toEqual(none);
      const ledger = JSON.parse(encoded) as {
        tables: Record<string, unknown[]>;
      };
      expect(Object.keys(ledger.tables).slice(0, -3), entry.tag).toEqual(
        Object.keys(tables),
      );
      const artifacts = { databaseSha256: hex(), ledgerSha256: hex() };
      validateRecovery(
        ledger,
        {
          version: 1,
          approvalReference: 'synthetic-prefix-replay',
          source: 'synthetic/prefix',
          ...artifacts,
          databaseCapturedAt: capturedAt,
          migrationDigest: registry.migrationDigest,
          writesFencedAt: capturedAt,
          currentLedgerConfirmedAt: new Date().toISOString(),
          invalidateAllSessions: true,
        },
        artifacts,
      );
      await reconcileLedger(client, ledger);
      expect(await holding(), entry.tag).toEqual(all);
    } finally {
      await client.query('rollback');
    }
    replayed.push(entry.tag);
  }
  expect(replayed).toEqual(journal.slice(oldest).map(({ tag }) => tag));
}, 180_000);
