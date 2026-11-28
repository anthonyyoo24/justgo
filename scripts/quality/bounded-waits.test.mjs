import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { blocks, output, reason } from '../../.claude/hooks/bounded-waits.mjs';
import {
  duration,
  maxTimeout,
  parseArgs,
  talksToGitHub,
  timedOut,
  waitFor,
} from './wait-for.mjs';

const hook = fileURLToPath(
  new URL('../../.claude/hooks/bounded-waits.mjs', import.meta.url),
);
const script = fileURLToPath(new URL('./wait-for.mjs', import.meta.url));

const run = (event) =>
  execFileSync('node', [hook], {
    input: JSON.stringify(event),
    encoding: 'utf8',
  });

test('denies a while or until loop that sleeps', () => {
  for (const command of [
    'until curl -sf localhost:8091; do sleep 5; done',
    'while true; do gh pr checks 1; sleep 30; done',
    'while :; do sleep 1; done',
    'cd x && until [ -f done ]; do sleep 2; done && echo ok',
    'echo start\nuntil test -e f\ndo\n  sleep 1\ndone',
    '(while ! kill -0 1; do sleep 1; done)',
    'if a; then while b; do sleep 1; done; fi',
    'while ! grep -q Ready log; do\n  /bin/sleep 0.5\ndone',
    'time while true; do sleep 1; done',
    'time -p until x; do sleep 1; done',
    'until sleep 1 && test -e f; do :; done',
    'while true; do echo done; sleep 1; done',
    'for i in 1 2; do while x; do sleep 1; done; done',
    'while x; do { sleep 1; }; done',
    'while true; do case $(cat s) in ready|done) break;; esac; sleep 1; done',
    'while true; do\n  case $s in\n    done) break ;;\n  esac\n  sleep 1\ndone',
    'while true; do case $s in (done) break;; esac; sleep 1; done',
    'while true; do (( done )); sleep 1; done',
    'while true; do echo ${done}; sleep 1; done',
    'while true; do case x in a) :;;\ndone|b) :;;\nesac; sleep 1; done',
    'while true; do # poll; done when ready\nsleep 1; done',
    'while true; do # wait; done\nsleep 1\ndone',
    'while true; do echo \\; done; sleep 1; done',
    'while true; do echo \\& done; sleep 1; done',
    'while true; do echo ${x:-a; done}; sleep 1; done',
    'i=0; while [ $i -lt 3 ]; do i=$((i+1)); done; sleep 5',
    '(while x; do :; done); sleep 1',
  ])
    assert.equal(blocks(command), true, command);
});

test('allows bounded loops, input loops and loops that never sleep', () => {
  for (const command of [
    'for i in 1 2 3; do curl -sf x && break; sleep 2; done',
    'while read -r pr; do gh pr view "$pr"; sleep 1; done < prs.txt',
    'gh pr list | while IFS= read -r line; do echo "$line"; sleep 1; done',
    'while read line; do echo $line; done',
    "node scripts/quality/wait-for.mjs --timeout 5m -- 'curl -sf x'",
    "sh -c 'until x; do sleep 1; done'",
    'cat <<EOF\nwhile true; do sleep 1; done\nEOF',
    'sleep 1 && while true; do echo; done',
    'echo "while you wait, sleep"',
    'git commit -m "until sleep"',
    'git log --until yesterday; sleep 1',
  ])
    assert.equal(blocks(command), false, command);
});

test('the hook reads long text in linear time', () => {
  for (const text of [
    'while x; do echo; done; '.repeat(20_000) + 'sleep 1',
    'sleep 1; '.repeat(20_000),
    `while ${'a '.repeat(100_000)}`,
    `${'while read x; '.repeat(20_000)}sleep 1`,
    `while${'\n'.repeat(50_000)}sleep`,
    `${'do '.repeat(50_000)}sleep`,
    `${'! '.repeat(50_000)}while x; do sleep 1; done`,
  ]) {
    const start = performance.now();
    blocks(text);
    assert.ok(performance.now() - start < 250, text.slice(0, 20));
  }
});

test('the hook denies with the reason and stays silent otherwise', () => {
  const denied = JSON.parse(
    run({
      tool_name: 'Bash',
      tool_input: { command: 'until false; do sleep 1; done' },
    }),
  );
  assert.deepEqual(denied, {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason,
    },
  });
  assert.match(reason, /wait-for\.mjs/);
  assert.equal(
    run({ tool_name: 'Bash', tool_input: { command: 'sleep 1' } }),
    '',
  );
  assert.equal(
    output({
      tool_name: 'Monitor',
      tool_input: { command: 'while true; do sleep 1; done' },
    }),
    undefined,
  );
});

test('a broken event never blocks the call', () => {
  assert.equal(
    execFileSync('node', [hook], { input: 'not json', encoding: 'utf8' }),
    '',
  );
  assert.equal(run({ tool_name: 'Bash', tool_input: {} }), '');
});

test('settings run the hook before every Bash call', () => {
  const { hooks } = JSON.parse(
    readFileSync(new URL('../../.claude/settings.json', import.meta.url)),
  );
  const command = 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/bounded-waits.mjs"';
  const matchers = hooks.PreToolUse.filter((group) =>
    group.hooks.some((entry) => entry.command === command),
  ).map((group) => group.matcher);
  assert.deepEqual(matchers, ['Bash']);
});

test('wait-for reads durations and refuses waits with no end', () => {
  assert.equal(duration('90'), 90_000);
  assert.equal(duration('20m'), 1_200_000);
  assert.equal(duration('1h'), 3_600_000);
  assert.equal(duration('500ms'), 500);
  assert.throws(() => duration('soon'), /not a duration/);
  assert.deepEqual(parseArgs(['--', 'true']), {
    timeout: 1_200_000,
    every: 10_000,
    command: 'true',
  });
  assert.equal(
    parseArgs(['--timeout', '5m', '--every', '2s', '--', 'a', 'b']).command,
    'a b',
  );
  assert.throws(() => parseArgs(['true']), /after --/);
  assert.throws(() => parseArgs(['--']), /after --/);
  assert.throws(() => parseArgs(['--timeout', '3h', '--', 'x']), /2h/);
  assert.equal(parseArgs(['--timeout', '2h', '--', 'x']).timeout, maxTimeout);
  assert.throws(() => parseArgs(['--every', '0', '--', 'x']), /100ms/);
  assert.throws(() => parseArgs(['--forever', '--', 'x']), /unknown/);
});

test('wait-for polls a GitHub check at most once a minute', () => {
  for (const command of [
    'gh pr checks 7',
    'test "$(gh pr view 7 --json state -q .state)" = MERGED',
    'git fetch && gh run view 1',
    'curl -sf https://api.github.com/repos/o/r/pulls/7',
    '(gh api repos/o/r)',
  ])
    assert.equal(talksToGitHub(command), true, command);
  for (const command of [
    'curl -sf localhost:8081',
    'git log',
    'ghost',
    'npx sigh',
  ])
    assert.equal(talksToGitHub(command), false, command);
  // A GitHub check defaults to 60s and refuses a shorter interval.
  assert.equal(parseArgs(['--', 'gh', 'pr', 'checks', '7']).every, 60_000);
  assert.equal(
    parseArgs(['--every', '2m', '--', 'gh pr checks 7']).every,
    120_000,
  );
  assert.throws(
    () => parseArgs(['--every', '15s', '--', 'gh pr checks 7']),
    /at least 60s for a check that talks to GitHub.*PR watcher/,
  );
  assert.throws(
    () => parseArgs(['--every', '59s', '--', 'curl https://api.github.com/x']),
    /at least 60s/,
  );
  // Other checks keep the short default.
  assert.equal(parseArgs(['--every', '2s', '--', 'curl -sf x']).every, 2_000);
});

test('wait-for returns once the check succeeds', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wait-for-'));
  const flag = join(dir, 'flag');
  setTimeout(() => writeFileSync(flag, ''), 300);
  const result = await waitFor({
    command: `test -e '${flag}' && echo ready`,
    timeout: 10_000,
    every: 100,
  });
  assert.equal(result.ok, true);
  assert.ok(result.tries > 1);
  assert.equal(result.output, 'ready\n');
});

test('wait-for kills a hanging try at the deadline and exits 124', () => {
  const start = Date.now();
  const result = spawnSync(
    'node',
    [
      script,
      '--timeout',
      '1s',
      '--every',
      '100ms',
      '--',
      'echo late; sleep 30',
    ],
    { encoding: 'utf8' },
  );
  assert.equal(result.status, timedOut);
  assert.ok(Date.now() - start < 5000);
  assert.equal(result.stdout, 'late\n');
  assert.match(result.stderr, /gave up after 1s and 1 tries/);
});

test('wait-for exits 0 on success and 2 on bad arguments', () => {
  const ok = spawnSync('node', [script, '--', 'echo hi'], { encoding: 'utf8' });
  assert.equal(ok.status, 0);
  assert.equal(ok.stdout, 'hi\n');
  assert.match(ok.stderr, /ready after 0s and 1 tries/);
  const bad = spawnSync('node', [script, 'true'], { encoding: 'utf8' });
  assert.equal(bad.status, 2);
});

test('wait-for does not wait on output a background child holds open', () => {
  const pidFile = join(mkdtempSync(join(tmpdir(), 'wait-for-')), 'pid');
  const start = Date.now();
  const result = spawnSync(
    'node',
    [
      script,
      '--timeout',
      '20s',
      '--',
      `echo up; (sleep 30 & echo $! > '${pidFile}'); true`,
    ],
    { encoding: 'utf8' },
  );
  try {
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, 'up\n');
    assert.ok(Date.now() - start < 5000);
  } finally {
    process.kill(Number(readFileSync(pidFile, 'utf8')));
  }
});

test('a signal stops wait-for and the try it is running', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'wait-for-'));
  const pidFile = join(dir, 'pid');
  const child = spawn(
    'node',
    [script, '--timeout', '1m', '--', `sh -c 'echo $$ > ${pidFile}; sleep 60'`],
    { stdio: 'ignore' },
  );
  const pid = await waitFor({
    command: `cat '${pidFile}'`,
    timeout: 10_000,
    every: 100,
  });
  assert.equal(pid.ok, true);
  const exited = new Promise((resolve) => child.on('exit', resolve));
  child.kill('SIGTERM');
  assert.equal(await exited, 143);
  const gone = await waitFor({
    command: `! kill -0 ${pid.output.trim()} 2>/dev/null`,
    timeout: 5_000,
    every: 100,
  });
  assert.equal(gone.ok, true, 'the try outlived wait-for');
});
