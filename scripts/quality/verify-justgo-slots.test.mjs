import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { localTestDatabaseUrl } from '../../apps/api/scripts/local-test-database.ts';
import {
  journeyEnvironment,
  journeyServiceUrls,
} from '../../e2e/support/environment.ts';
import {
  acquire,
  held,
  instanceState,
  processLiveness,
  release,
  slotEnvironment,
  slotPorts,
  tryAcquire,
} from '../../.claude/skills/verify-justgo/bin/slots.ts';

function registry(t) {
  const folder = mkdtempSync(path.join(tmpdir(), 'verify-slots-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

const owner = (name, pid = 100) => ({
  worktree: `/work/${name}`,
  pid,
  started: 'Mon Nov 24 10:00:00 2026',
});
const alive = () => true;

test('gives each checkout the lowest free slot and the same slot again on a repeat', (t) => {
  const folder = registry(t);
  assert.equal(tryAcquire(folder, owner('a'), 3, alive).slot, 1);
  assert.equal(tryAcquire(folder, owner('b'), 3, alive).slot, 2);
  assert.equal(tryAcquire(folder, owner('a', 200), 3, alive).slot, 1);
  assert.equal(held(folder, '/work/a', alive).pid, 200);
  assert.equal(tryAcquire(folder, owner('c'), 3, alive).slot, 3);
  assert.equal(tryAcquire(folder, owner('d'), 3, alive), undefined);
  release(folder, '/work/b');
  assert.equal(tryAcquire(folder, owner('d'), 3, alive).slot, 2);
});

test('reclaims a slot whose owner process or worktree is gone', (t) => {
  const folder = registry(t);
  tryAcquire(folder, owner('a', 1), 2, alive);
  tryAcquire(folder, owner('b', 2), 2, alive);
  assert.equal(tryAcquire(folder, owner('c'), 2, alive), undefined);
  const firstDead = (hold) => hold.pid !== 1;
  assert.equal(tryAcquire(folder, owner('c'), 2, firstDead).slot, 1);
  assert.equal(held(folder, '/work/a', alive), undefined);
});

test('ignores a stale hold for its own checkout until it is acquired again', (t) => {
  const folder = registry(t);
  const dead = () => false;
  assert.equal(held(folder, '/work/a', alive), undefined);
  tryAcquire(folder, owner('a'), 1, alive);
  assert.equal(held(folder, '/work/a', dead), undefined);
  assert.equal(tryAcquire(folder, owner('a', 300), 1, dead).slot, 1);
  assert.equal(held(folder, '/work/a', alive).pid, 300);
});

test('stops waiting at its deadline when every slot stays held', async (t) => {
  const folder = registry(t);
  tryAcquire(folder, owner('a'), 1, alive);
  const started = Date.now();
  const hold = await acquire(folder, owner('b'), {
    count: 1,
    waitMs: 300,
    pollMs: 50,
    live: alive,
  });
  assert.equal(hold, undefined);
  assert.ok(Date.now() - started >= 300);
  assert.ok(Date.now() - started < 2_000);
});

test('takes a slot freed while it waits', async (t) => {
  const folder = registry(t);
  tryAcquire(folder, owner('a'), 1, alive);
  setTimeout(() => release(folder, '/work/a'), 100);
  const hold = await acquire(folder, owner('b'), {
    count: 1,
    waitMs: 5_000,
    pollMs: 50,
    live: alive,
  });
  assert.equal(hold.slot, 1);
});

test('keeps a serving slot held until bin/verify stop removes its state', (t) => {
  const folder = registry(t);
  tryAcquire(folder, owner('a'), 1, alive);
  mkdirSync(path.join(folder, '1'));
  writeFileSync(path.join(folder, '1', 'serving.json'), '{}');
  assert.throws(() => release(folder, '/work/a'), /Slot 1 is serving/);
  assert.equal(held(folder, '/work/a', alive).slot, 1);
  rmSync(path.join(folder, '1', 'serving.json'));
  assert.equal(release(folder, '/work/a').slot, 1);
  assert.equal(release(folder, '/work/a'), undefined);
});

test('gives each slot distinct ports that pass the loopback guards', () => {
  const seen = new Set([3000, 8081, 8091, 54329, 54341]);
  for (const slot of [1, 2, 3]) {
    const env = slotEnvironment('/main/.local/verify-justgo/slots', slot);
    const ports = Object.values(slotPorts(slot));
    for (const port of ports) {
      assert.ok(!seen.has(port), `port ${port} is already in use`);
      seen.add(port);
    }
    assert.deepEqual(journeyServiceUrls(env), {
      api: `http://127.0.0.1:${3100 + slot}`,
      app: `http://127.0.0.1:${8100 + slot}`,
    });
    assert.equal(
      journeyEnvironment(env).runtimeUrl,
      `postgresql://justgo_runtime@127.0.0.1:${54350 + slot}/justgo_test`,
    );
    localTestDatabaseUrl(env.JUSTGO_TEST_ADMIN_DATABASE_URL);
    assert.equal(
      env.JUSTGO_LOCAL_DATABASE_DIR,
      `/main/.local/verify-justgo/slots/${slot}`,
    );
    assert.equal(instanceState('/work/a', env), env.JUSTGO_VERIFY_STATE);
  }
  assert.equal(instanceState('/work/a', {}), '/work/a/.local/verify-justgo');
});

test('judges a real owner by its start time and worktree', async (t) => {
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
    stdio: 'ignore',
  });
  t.after(() => child.kill('SIGKILL'));
  const started = execFileSync(
    'ps',
    ['-o', 'lstart=', '-p', String(child.pid)],
    {
      encoding: 'utf8',
    },
  ).trim();
  const worktree = registry(t);
  const real = { worktree, pid: child.pid, started };
  assert.equal(processLiveness(real), true);
  assert.equal(
    processLiveness({ ...real, started: 'Thu Jan  1 00:00:00 1970' }),
    false,
  );
  assert.equal(
    processLiveness({ ...real, worktree: path.join(worktree, 'gone') }),
    false,
  );
  child.kill('SIGKILL');
  await new Promise((resolve) => child.once('exit', resolve));
  assert.equal(processLiveness(real), false);
});

test('names the first caller above the shells as the owner', () => {
  // node -> sh -> sh -> node: the owner is this test process, not either shell.
  const script = `${JSON.stringify(process.execPath)} --input-type=module -e ${JSON.stringify(
    `import { callerPid } from ${JSON.stringify(
      new URL(
        '../../.claude/skills/verify-justgo/bin/slots.ts',
        import.meta.url,
      ).href,
    )}; console.log(callerPid());`,
  )}`;
  const output = execFileSync(
    'sh',
    ['-c', `sh -c '${script.replaceAll("'", "'\\''")}'`],
    {
      encoding: 'utf8',
    },
  );
  assert.equal(Number(output.trim()), process.pid);
});
