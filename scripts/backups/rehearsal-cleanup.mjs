import { rm } from 'node:fs/promises';
import { escapeIdentifier } from 'pg';

const cleanupFailure = 'Recovery rehearsal cleanup incomplete';
const restoreName = /^justgo_restore_[0-9a-f]{12}$/;

/** A manual restore uses the same database names, so only this comment marks a rehearsal's own. */
export const rehearsalMarker = 'justgo recovery rehearsal';

export const rehearsalLocked =
  'another rehearsal holds the lock. A killed run keeps it until PostgreSQL notices its connection closed, so retry in a minute';

/**
 * The backup role's comment names the databases a run will create, before it creates them. A run
 * killed between `CREATE DATABASE` and the database comment still leaves a name the next run finds.
 */
export const pendingDatabases = (names) =>
  `${rehearsalMarker}: ${names.join(' ')}`;

/**
 * Drop what a killed rehearsal left on the guarded loopback cluster. The session lock is held
 * until `admin` ends, and a killed run's lock ends with its session, so a free lock means any
 * marked database and the backup role are stale. Only the caller validates the admin target.
 */
export async function dropStaleRehearsal(admin) {
  const { rows } = await admin.query(
    "select pg_try_advisory_lock(hashtextextended('justgo recovery rehearsal', 0)) as acquired",
  );
  if (!rows[0].acquired) throw new Error(rehearsalLocked);
  const marked = await admin.query(
    `select d.datname from pg_database d
      join pg_shdescription s on s.objoid=d.oid and s.classoid='pg_database'::regclass
      where d.datname ~ '^justgo_restore_[0-9a-f]{12}$' and s.description=$1`,
    [rehearsalMarker],
  );
  const role = await admin.query(
    "select shobj_description(oid, 'pg_authid') as note from pg_roles where rolname='justgo_backup'",
  );
  const note = role.rows[0]?.note ?? '';
  const pending = note.startsWith(pendingDatabases([]))
    ? note.slice(pendingDatabases([]).length).split(' ')
    : [];
  const stale = new Set([
    ...marked.rows.map(({ datname }) => datname),
    ...pending,
  ]);
  for (const name of stale)
    if (restoreName.test(name))
      await admin.query(
        `drop database if exists ${escapeIdentifier(name)} with(force)`,
      );
  await admin.query('drop role if exists justgo_backup');
}

/** Release only owned resources; one failure must not retain later resources. */
export async function cleanupRehearsal(
  { pools, clients, ownedDatabases, ownsRole, admin, directory },
  rehearsalFailure,
  { remove = rm, report = console.error } = {},
) {
  const actions = [
    ...pools.map((pool) => () => pool.end()),
    ...clients.map((client) => () => client.end()),
    ...ownedDatabases
      .toReversed()
      .map(
        (name) => () =>
          admin.query(`drop database ${escapeIdentifier(name)} with(force)`),
      ),
    ...(ownsRole ? [() => admin.query('drop role justgo_backup')] : []),
    ...(admin ? [() => admin.end()] : []),
    () => remove(directory, { recursive: true, force: true }),
  ];
  let incomplete = false;
  for (const action of actions) {
    try {
      await action();
    } catch {
      // Driver/filesystem errors can include connection details or key paths.
      incomplete = true;
    }
  }
  if (incomplete) {
    if (!rehearsalFailure) throw new Error(cleanupFailure);
    report(cleanupFailure);
  }
  if (rehearsalFailure) throw rehearsalFailure;
}
