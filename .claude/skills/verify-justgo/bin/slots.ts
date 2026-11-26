// Verify slots let several checkouts serve side by side. Each slot owns its
// ports, its own loopback Postgres cluster (still database justgo_test) and its
// serve state. A SQLite registry in the main checkout's .local records who holds
// which slot, and its transactions keep two acquirers off one slot.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const defaultSlotCount = 3;
const defaultWaitMinutes = 10;

export type Owner = { worktree: string; pid: number; started: string };
export type Hold = Owner & { slot: number; acquired: string };
/** Whether a recorded owner still exists: its process, unrecycled, and its worktree. */
export type Liveness = (owner: Owner) => boolean;

export function slotPorts(slot: number) {
  return { api: 3100 + slot, app: 8100 + slot, database: 54350 + slot };
}

/** The variables bin/verify exports for a held slot. */
export function slotEnvironment(folder: string, slot: number) {
  const { api, app, database } = slotPorts(slot);
  const state = path.join(folder, String(slot));
  // initdb trusts loopback connections, so the URLs carry no password.
  const url = (role: string) =>
    `postgresql://${role}@127.0.0.1:${database}/justgo_test`;
  return {
    JUSTGO_VERIFY_SLOT: String(slot),
    JUSTGO_VERIFY_STATE: state,
    JUSTGO_JOURNEY_API_PORT: String(api),
    JUSTGO_JOURNEY_APP_PORT: String(app),
    JUSTGO_LOCAL_DATABASE_DIR: state,
    JUSTGO_LOCAL_DATABASE_PORT: String(database),
    DATABASE_URL: url('justgo_runtime'),
    MIGRATION_DATABASE_URL: url('justgo_migrator'),
    JUSTGO_TEST_ADMIN_DATABASE_URL: url('postgres'),
    DATABASE_SSL: 'disable',
  };
}

/** Where serving.json and the database marker live for this instance. */
export function instanceState(root: string, env = process.env) {
  return env.JUSTGO_VERIFY_STATE ?? path.join(root, '.local/verify-justgo');
}

function open(folder: string) {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path.join(folder, 'slots.sqlite'));
  db.exec(`pragma busy_timeout = 10000;
    create table if not exists holds (
      slot integer primary key,
      worktree text not null unique,
      pid integer not null,
      started text not null,
      acquired text not null
    ) strict`);
  return db;
}

function transaction<T>(folder: string, work: (db: DatabaseSync) => T): T {
  const db = open(folder);
  try {
    db.exec('begin immediate');
    try {
      const result = work(db);
      db.exec('commit');
      return result;
    } catch (error) {
      db.exec('rollback');
      throw error;
    }
  } finally {
    db.close();
  }
}

const holds = (db: DatabaseSync) =>
  db.prepare('select * from holds order by slot').all() as Hold[];

/** Takes this worktree's slot, or the lowest free one, reclaiming dead holds. */
export function tryAcquire(
  folder: string,
  owner: Owner,
  count: number,
  live: Liveness,
  now = new Date(),
): Hold | undefined {
  return transaction(folder, (db) => {
    const current = holds(db).filter((hold) => {
      if (hold.worktree === owner.worktree || live(hold)) return true;
      db.prepare('delete from holds where slot = ?').run(hold.slot);
      return false;
    });
    const mine = current.find((hold) => hold.worktree === owner.worktree);
    const taken = new Set(current.map((hold) => hold.slot));
    const slot =
      mine?.slot ??
      Array.from({ length: count }, (_, index) => index + 1).find(
        (candidate) => !taken.has(candidate),
      );
    if (slot === undefined) return undefined;
    const hold: Hold = { ...owner, slot, acquired: now.toISOString() };
    db.prepare(
      `insert into holds (slot, worktree, pid, started, acquired)
       values (:slot, :worktree, :pid, :started, :acquired)
       on conflict (slot) do update set pid = :pid, started = :started, acquired = :acquired`,
    ).run(hold);
    return hold;
  });
}

export async function acquire(
  folder: string,
  owner: Owner,
  {
    count,
    waitMs,
    live,
    pollMs = 5_000,
  }: { count: number; waitMs: number; live: Liveness; pollMs?: number },
) {
  const deadline = Date.now() + waitMs;
  for (;;) {
    const hold = tryAcquire(folder, owner, count, live);
    if (hold || Date.now() >= deadline) return hold;
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(pollMs, Math.max(deadline - Date.now(), 0))),
    );
  }
}

/** The worktree's slot while its owner lives. A dead owner's slot is free to reclaim. */
export function held(folder: string, worktree: string, live: Liveness) {
  if (!existsSync(path.join(folder, 'slots.sqlite'))) return undefined;
  const hold = transaction(folder, (db) =>
    holds(db).find((candidate) => candidate.worktree === worktree),
  );
  if (!hold || live(hold)) return hold;
  console.error(
    `Ignored verify slot ${hold.slot}: the session that acquired it has ended. Run bin/verify slot acquire to use a slot.`,
  );
  return undefined;
}

/** Frees the worktree's slot. A slot still serving stays held until bin/verify stop. */
export function release(folder: string, worktree: string) {
  return transaction(folder, (db) => {
    const hold = holds(db).find((candidate) => candidate.worktree === worktree);
    if (!hold) return undefined;
    if (existsSync(path.join(folder, String(hold.slot), 'serving.json')))
      throw new Error(
        `Slot ${hold.slot} is serving. Run bin/verify stop first.`,
      );
    db.prepare('delete from holds where slot = ?').run(hold.slot);
    return hold;
  });
}

const sh = (command: string, args: string[]) =>
  execFileSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();

function startTime(pid: number) {
  try {
    return sh('ps', ['-o', 'lstart=', '-p', String(pid)]);
  } catch {
    return '';
  }
}

/** A recycled pid has a different start time, so it does not keep a hold. */
export const processLiveness: Liveness = ({ worktree, pid, started }) =>
  existsSync(worktree) && startTime(pid) === started;

/**
 * The session that called bin/verify: the first ancestor that is not a shell.
 * In Claude Code that is the agent process, which outlives each Bash call.
 */
export function callerPid(from = process.ppid) {
  const wrappers = new Set([
    'sh',
    'bash',
    'zsh',
    'dash',
    'fish',
    'env',
    'timeout',
    'nice',
  ]);
  for (let pid = from; pid > 1;) {
    const [parent, ...name] = sh('ps', ['-o', 'ppid=,comm=', '-p', String(pid)])
      .trim()
      .split(/\s+/);
    if (!wrappers.has(path.basename(name.join(' ')).replace(/^-/, '')))
      return pid;
    pid = Number(parent);
  }
  return from;
}

function checkout() {
  const worktree = realpathSync(sh('git', ['rev-parse', '--show-toplevel']));
  const common = sh('git', [
    'rev-parse',
    '--path-format=absolute',
    '--git-common-dir',
  ]);
  return {
    worktree,
    folder: path.join(path.dirname(common), '.local/verify-justgo/slots'),
  };
}

function slotCount(env = process.env) {
  const raw = env.JUSTGO_VERIFY_SLOTS ?? String(defaultSlotCount);
  if (!/^[1-9]$/.test(raw))
    throw new Error('JUSTGO_VERIFY_SLOTS must be 1 to 9');
  return Number(raw);
}

const lines = (env: Record<string, string>) =>
  Object.entries(env)
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');

async function main([command, ...args]: string[]) {
  const { worktree, folder } = checkout();
  switch (command) {
    case 'acquire': {
      const flag = args.indexOf('--wait');
      const minutes = flag >= 0 ? args[flag + 1] : String(defaultWaitMinutes);
      if (
        args.length !== (flag >= 0 ? 2 : 0) ||
        !minutes ||
        !/^\d+(\.\d+)?$/.test(minutes)
      )
        throw new Error('Usage: bin/verify slot acquire [--wait <minutes>]');
      const pid = callerPid();
      const count = slotCount();
      const hold = await acquire(
        folder,
        { worktree, pid, started: startTime(pid) },
        { count, waitMs: Number(minutes) * 60_000, live: processLiveness },
      );
      if (!hold) {
        console.error(
          `All ${count} verify slots stayed held for ${minutes} minutes. Holders:\n` +
            transaction(folder, holds)
              .map(
                (h) =>
                  `  slot ${h.slot}: ${h.worktree} (pid ${h.pid}, since ${h.acquired})`,
              )
              .join('\n'),
        );
        return 1;
      }
      console.info(lines(slotEnvironment(folder, hold.slot)));
      return 0;
    }
    case 'release': {
      const hold = release(folder, worktree);
      if (!hold) {
        console.info('This checkout holds no verify slot');
        return 0;
      }
      console.info(`Released verify slot ${hold.slot}`);
      return 0;
    }
    case 'env': {
      const hold = held(folder, worktree, processLiveness);
      if (hold) console.info(lines(slotEnvironment(folder, hold.slot)));
      return 0;
    }
    default:
      throw new Error(
        'Usage: bin/verify slot acquire [--wait <minutes>] | release',
      );
  }
}

if (import.meta.main) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 2;
  }
}
