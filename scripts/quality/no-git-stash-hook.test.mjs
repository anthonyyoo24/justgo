import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  blocks,
  output,
  reason,
  stashCommands,
} from '../../.claude/hooks/no-git-stash.mjs';

const hook = fileURLToPath(
  new URL('../../.claude/hooks/no-git-stash.mjs', import.meta.url),
);

const run = (event) =>
  execFileSync('node', [hook], {
    input: JSON.stringify(event),
    encoding: 'utf8',
  });

test('denies each command that changes the shared stash', () => {
  for (const command of [
    'git stash',
    'git stash -u',
    'git stash push -m wip',
    'git stash save wip',
    'git stash pop',
    'git stash apply stash@{0}',
    'git stash drop',
    'git stash clear',
    'git stash branch tmp',
    'git -C /tmp/repo stash',
    'git -c core.pager=cat stash pop',
    'GIT_DIR=x git stash',
    '/usr/bin/git stash',
    'env git stash',
    'cd apps && git stash && git pull',
    'git status; git stash pop',
    'false || git stash',
    '(git stash)',
    '{ git stash; }',
    'echo $(git stash)',
    'echo `git stash`',
    'echo ok\ngit stash pop',
    'git \\\n  stash',
    // #657's verifier found these passed.
    'if git stash pop; then echo ok; fi',
    'for f in a; do git stash; done',
    'while true; do git stash; done',
    'sudo git stash',
    'sudo -u bob git stash pop',
    'timeout 10 git stash',
    'nice -n 5 git stash',
    'xargs git stash',
    'git --no-pager stash',
    'git --git-dir .git stash',
    'git --work-tree . stash pop',
    '\\git stash',
    '>out git stash',
    '2>&1 git stash pop',
    'git --git-dir=.git stash drop',
    'git stash store abc',
  ])
    assert.equal(blocks(command), true, command);
});

test('allows reading the stash and every other command', () => {
  for (const command of [
    'git stash list',
    "git stash list --format='%H %gs'",
    'git stash show -p stash@{0}',
    'git status',
    'git commit -m "wip: git stash replacement"',
    "echo 'git stash pop'",
    'cat <<EOF\ngit stash\nEOF',
    'git stashed',
    'grep -n "stash" notes.md',
    'git log --grep stash',
    'git stash create',
    'git -C stash log',
    'git -c stash.showPatch=true log',
    'if [ -d .git ]; then git status; fi',
    'sudo ls',
    'FOO=1 BAR=2',
  ])
    assert.equal(blocks(command), false, command);
});

test('reads the subcommand of each stash in the text', () => {
  assert.deepEqual(stashCommands('git stash list && git stash pop'), [
    'list',
    'pop',
  ]);
  assert.deepEqual(stashCommands('git stash'), ['']);
});

test('the hook denies with the reason and stays silent otherwise', () => {
  const denied = JSON.parse(
    run({ tool_name: 'Bash', tool_input: { command: 'git stash pop' } }),
  );
  assert.deepEqual(denied, {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason,
    },
  });
  assert.match(reason, /wip:/);
  assert.equal(
    run({ tool_name: 'Bash', tool_input: { command: 'git stash list' } }),
    '',
  );
  assert.equal(
    output({ tool_name: 'Agent', tool_input: { command: 'git stash' } }),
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

test('reads a very long command in linear time', () => {
  for (const text of [
    '$'.repeat(50_000),
    'sudo '.repeat(50_000),
    'git -C '.repeat(50_000),
  ]) {
    const start = performance.now();
    blocks(text);
    assert.ok(performance.now() - start < 250, text.slice(0, 12));
  }
});

test('settings run the hook before every Bash call', () => {
  const { hooks } = JSON.parse(
    readFileSync(new URL('../../.claude/settings.json', import.meta.url)),
  );
  const command = 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/no-git-stash.mjs"';
  const matchers = hooks.PreToolUse.filter((group) =>
    group.hooks.some((entry) => entry.command === command),
  ).map((group) => group.matcher);
  assert.deepEqual(matchers, ['Bash']);
});
