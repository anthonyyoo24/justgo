import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { is } from 'drizzle-orm';
import { PgTable, getTableConfig } from 'drizzle-orm/pg-core';
import * as schema from '../../apps/api/src/db/schema/index.ts';
import {
  dumpOnlyLedgerColumns,
  dumpOnlyTables,
  ledgerColumnSince,
  ledgerTableSince,
  ledgerTables,
  oldestBackupPrefix,
  reviewedMigrations,
} from './snapshot.mjs';

const tables = new Map(
  Object.values(schema)
    .filter((value) => is(value, PgTable))
    .map((table) => getTableConfig(table))
    .map(({ name, columns }) => [name, columns.map((column) => column.name)]),
);
const list = (csv) => (csv ? csv.split(',') : []);

test('every schema table is either a ledger table or dump-only', () => {
  assert.ok(tables.size > 0);
  for (const name of tables.keys())
    assert.ok(
      Object.hasOwn(ledgerTables, name) !== dumpOnlyTables.includes(name),
      `Put justgo.${name} in exactly one of ledgerTables and dumpOnlyTables in scripts/backups/snapshot.mjs. A restore replays only ledgerTables over the older dump, so a table that records a deletion, revocation or tombstone is a ledger table.`,
    );
  for (const name of [...Object.keys(ledgerTables), ...dumpOnlyTables])
    assert.ok(
      tables.has(name),
      `${name} is not a table in apps/api/src/db/schema`,
    );
});

test('every column of a ledger table is either replayed or dump-only', () => {
  for (const [name, columns] of Object.entries(ledgerTables))
    assert.deepEqual(
      [...list(columns), ...list(dumpOnlyLedgerColumns[name])].sort(),
      [...tables.get(name)].sort(),
      `List each justgo.${name} column once, in ledgerTables or dumpOnlyLedgerColumns in scripts/backups/snapshot.mjs. Replay a column that records a deletion or revocation.`,
    );
  for (const name of Object.keys(dumpOnlyLedgerColumns))
    assert.ok(
      Object.hasOwn(ledgerTables, name),
      `${name} is not a ledger table`,
    );
});

const migrations = new URL('../../apps/api/drizzle/', import.meta.url);
const tags = reviewedMigrations(migrations.pathname).map(({ tag }) => tag);
const sql = (tag) => readFileSync(new URL(`${tag}.sql`, migrations), 'utf8');

test('every ledger table and later ledger column names the migration that created it (#616)', () => {
  const fix =
    'A backup of an older hosted prefix captures only what that prefix created, so name the creating migration in ledgerTableSince or ledgerColumnSince in scripts/backups/snapshot.mjs.';
  assert.deepEqual(
    Object.keys(ledgerTableSince).sort(),
    Object.keys(ledgerTables).sort(),
    fix,
  );
  for (const [name, tag] of Object.entries(ledgerTableSince)) {
    assert.ok(tags.includes(tag), `${name}: ${tag} is not in the journal`);
    assert.match(
      sql(tag),
      new RegExp(`CREATE TABLE "justgo"\\."${name}"`),
      `${name}: ${fix}`,
    );
  }
  for (const [key, tag] of Object.entries(ledgerColumnSince)) {
    const [name, column] = key.split('.');
    assert.ok(
      list(ledgerTables[name]).includes(column),
      `${key} is not a replayed ledger column`,
    );
    assert.ok(tags.includes(tag), `${key}: ${tag} is not in the journal`);
    assert.ok(
      tags.indexOf(tag) > tags.indexOf(ledgerTableSince[name]),
      `${key} must come after its table`,
    );
    assert.match(
      sql(tag),
      new RegExp(`ADD COLUMN "?${column}"?`),
      `${key}: ${fix}`,
    );
  }
});

test('the hosted migration prefix stays backed up and replayable (#616)', () => {
  const hashes = JSON.parse(
    readFileSync(
      new URL(
        '../../apps/api/tests/db/fixtures/applied-migration-hashes.json',
        import.meta.url,
      ),
      'utf8',
    ),
  );
  const applied = Object.keys(hashes.applied).map((file) =>
    file.replace(/\.sql$/, ''),
  );
  assert.ok(tags.includes(oldestBackupPrefix));
  // Every ledger table the restore cannot skip exists at the oldest prefix.
  for (const [name, tag] of Object.entries(ledgerTableSince))
    if (name !== 'app_store_subscriptions')
      assert.ok(tags.indexOf(tag) <= tags.indexOf(oldestBackupPrefix), name);
  assert.ok(
    tags.indexOf(oldestBackupPrefix) <= tags.indexOf(applied.at(-1)),
    'Keep oldestBackupPrefix at or before the newest migration a hosted database has run, or that database cannot be backed up.',
  );
});
