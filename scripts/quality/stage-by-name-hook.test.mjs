import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { gitCommands } from '../../.claude/hooks/git-commands.mjs';
import { blocks, output, reason } from '../../.claude/hooks/stage-by-name.mjs';

const hook = fileURLToPath(
  new URL('../../.claude/hooks/stage-by-name.mjs', import.meta.url),
);

const run = (event) =>
  execFileSync('node', [hook], {
    input: JSON.stringify(event),
    encoding: 'utf8',
  });

test('denies staging every file in the folder', () => {
  for (const command of [
    'git add -A',
    'git add --all',
    'git add .',
    'git add ./',
    'git add :/',
    'git add *',
    'git add -Av',
    'git add -v .',
    'git add -- .',
    'git add --no-ignore-removal',
    'git -C apps add .',
    'git add -A && git commit -m wip',
    'git status; git add .',
    'cd apps && git add -A apps/mobile',
    '\\git add -A',
    '>log git add .',
    'git add --al',
    'git add --a',
    'git add --no-ignore-rem',
    'git add ..',
    'git add ../..',
    'git add ../',
    'git add -- "*"',
    'git add "*"',
    "git add '.'",
  ])
    assert.equal(blocks(command), true, command);
});

test('allows staging named files, owned folders and tracked files', () => {
  for (const command of [
    'git add apps/api/src/a.ts apps/api/src/a.test.ts',
    'git add apps/api/src/feature/',
    'git add -u',
    'git add -p apps/a.ts',
    'git add .claude/hooks/x.mjs',
    'git add ./scripts/quality/x.mjs',
    'git commit -am fix',
    "git commit -m 'git add -A'",
    "echo 'git add .'",
    'cat <<EOF\ngit add -A\nEOF',
    'git status --short',
    'git add -n .',
    'git add --dry-run -A',
    'git add -u .',
    'git add --update :/',
    'git add ../sibling/a.ts',
    'git add ./a.ts',
    'git add "apps/a b.ts"',
  ])
    assert.equal(blocks(command), false, command);
});

test('the shared parser reads git past wrappers, redirections and options', () => {
  const subs = (command) => gitCommands(command).map(({ sub }) => sub);
  assert.deepEqual(subs('git --git-dir .git stash'), ['stash']);
  assert.deepEqual(subs('git --work-tree . stash pop'), ['stash']);
  assert.deepEqual(subs('git --namespace x log'), ['log']);
  assert.deepEqual(subs('\\git stash'), ['stash']);
  assert.deepEqual(subs('>out git stash'), ['stash']);
  assert.deepEqual(subs('2>&1 git stash'), ['stash']);
  assert.deepEqual(subs('git 2>/dev/null stash'), ['stash']);
  assert.deepEqual(subs('git stash 2>&1 | cat'), ['stash']);
  assert.deepEqual(subs('A=1 > out git status'), ['status']);
  assert.deepEqual(subs('sudo -u bob git push'), ['push']);
  assert.deepEqual(subs('echo git && ls'), []);
  assert.deepEqual(gitCommands('git add -v a b')[0].args, ['-v', 'a', 'b']);
  assert.deepEqual(gitCommands('git')[0], { sub: '', args: [] });
});

test('the parser reads long text in linear time', () => {
  for (const text of [
    'git add a; '.repeat(20_000),
    `git ${'-c x=y '.repeat(50_000)}add .`,
    `${'> '.repeat(100_000)}git add .`,
    '2>&1 '.repeat(50_000),
  ]) {
    const start = performance.now();
    blocks(text);
    assert.ok(performance.now() - start < 250, text.slice(0, 20));
  }
});

test('the hook denies with the reason and stays silent otherwise', () => {
  const denied = JSON.parse(
    run({ tool_name: 'Bash', tool_input: { command: 'git add -A' } }),
  );
  assert.deepEqual(denied, {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason,
    },
  });
  assert.match(reason, /by name/);
  assert.equal(
    run({ tool_name: 'Bash', tool_input: { command: 'git add a.ts' } }),
    '',
  );
  assert.equal(
    output({ tool_name: 'Agent', tool_input: { command: 'git add -A' } }),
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
  const command = 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/stage-by-name.mjs"';
  const matchers = hooks.PreToolUse.filter((group) =>
    group.hooks.some((entry) => entry.command === command),
  ).map((group) => group.matcher);
  assert.deepEqual(matchers, ['Bash']);
});
