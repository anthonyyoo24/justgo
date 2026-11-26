import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { blocks, reason } from '../../.claude/hooks/preview-pick.mjs';

const hook = fileURLToPath(
  new URL('../../.claude/hooks/preview-pick.mjs', import.meta.url),
);
const previewDir =
  '/Users/anthony/Documents/apps/justgo/.claude/worktrees/preview-8081';

const run = (event) =>
  execFileSync('node', [hook], {
    input: JSON.stringify(event),
    encoding: 'utf8',
  });

test('denies copying work into preview by hand', () => {
  for (const command of [
    // The copy that started the 2026-11-26 day-sheet tangle, over SSH.
    `ssh anthony@10.0.0.182 'export PATH=/opt/homebrew/bin:$PATH; cd ${previewDir} && git cherry-pick 8a3896d0'`,
    `git -C ${previewDir} cherry-pick 8a3896d0`,
    `cd ${previewDir} && git merge origin/claude/final-preview`,
    `cd "${previewDir}" && git rebase origin/main`,
    `cd ${previewDir} && git pull`,
    `cd ${previewDir} && git am < fix.patch`,
    `cd ${previewDir} && git -c core.editor=true cherry-pick -x abc123`,
  ])
    assert.equal(blocks(command), true, command);
});

test('denies a raw pick from a session already in preview', () => {
  assert.equal(blocks('git cherry-pick abc123', previewDir), true);
  assert.equal(blocks('git merge origin/main', previewDir), true);
});

test('denies starting a branch from preview', () => {
  for (const command of [
    'git worktree add -b claude/fix .claude/worktrees/fix preview/8081',
    'git worktree add .claude/worktrees/fix -b claude/fix preview/8081',
    'git checkout -b claude/fix preview/8081',
    'git switch -c claude/fix preview/8081',
  ])
    assert.equal(blocks(command), true, command);
});

test('allows the script, reading preview, reverts and finishing a stopped pick', () => {
  for (const command of [
    'node scripts/quality/preview.mjs pick 8a3896d0',
    `cd ${previewDir} && node ../../../scripts/quality/preview.mjs pick abc`,
    `cd ${previewDir} && git cherry-pick --continue`,
    `cd ${previewDir} && git cherry-pick --abort`,
    `cd ${previewDir} && git revert --no-edit abc123`,
    `cd ${previewDir} && git log --merges --oneline`,
    'git log --oneline origin/main..preview/8081',
    'git merge-base origin/main preview/8081',
    'git rev-list --count origin/main..preview/8081',
    // A new worktree of preview itself starts no branch.
    `git worktree add ${previewDir} preview/8081`,
    // Work in another worktree after leaving preview.
    `cd ${previewDir} && git log -1; cd ../fix && git rebase origin/main`,
    'git rebase origin/main',
    'git cherry-pick abc123',
  ])
    assert.equal(blocks(command), false, command);
});

test('the hook denies through its JSON contract and names the script', () => {
  const denied = JSON.parse(
    run({
      tool_name: 'Bash',
      cwd: previewDir,
      tool_input: { command: 'git cherry-pick abc123' },
    }),
  );
  assert.equal(denied.hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(denied.hookSpecificOutput.permissionDecisionReason, reason);
  assert.match(reason, /scripts\/quality\/preview\.mjs pick/);
  assert.equal(
    run({ tool_name: 'Bash', tool_input: { command: 'git status' } }),
    '',
  );
  assert.equal(run({ tool_name: 'Read', tool_input: {} }), '');
});

test('settings run the hook on every Bash call', () => {
  const settings = JSON.parse(
    readFileSync(
      new URL('../../.claude/settings.json', import.meta.url),
      'utf8',
    ),
  );
  const bash = settings.hooks.PreToolUse.find(
    ({ matcher }) => matcher === 'Bash',
  );
  assert.ok(
    bash.hooks.some(({ command }) => command.includes('preview-pick.mjs')),
  );
});
