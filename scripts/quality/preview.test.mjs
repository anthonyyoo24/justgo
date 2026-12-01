import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  check,
  foreignCommits,
  orphanCommits,
  orphans,
  previewWorktree,
} from './preview.mjs';

const git = (cwd, ...args) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

function commit(cwd, file, text, message) {
  writeFileSync(join(cwd, file), text);
  git(cwd, 'add', file);
  git(cwd, 'commit', '-q', '-m', message);
  return git(cwd, 'rev-parse', 'HEAD');
}

// main, an open PR branch, and a preview branch that merged the PR and holds
// a copy of work that no PR carries, as preview/8081 did on 2026-11-26.
function repository() {
  const cwd = mkdtempSync(join(tmpdir(), 'preview-'));
  git(cwd, 'init', '-q', '-b', 'main');
  git(cwd, 'config', 'user.email', 'test@example.invalid');
  git(cwd, 'config', 'user.name', 'Test');
  git(cwd, 'config', 'commit.gpgsign', 'false');
  commit(cwd, 'base.txt', 'base\n', 'base');
  git(cwd, 'checkout', '-q', '-b', 'pr');
  const pr = commit(cwd, 'pr.txt', 'pr\n', 'feat: the open PR');
  git(cwd, 'checkout', '-q', '-b', 'preview/8081', 'main');
  git(cwd, 'merge', '-q', '--no-edit', '--no-ff', 'pr');
  const previewOnly = commit(
    cwd,
    'saving.txt',
    'card\n',
    'feat: saving card only on preview',
  );
  git(cwd, 'checkout', '-q', 'main');
  return { cwd, pr, previewOnly };
}

const options = (cwd, openHeads) => ({
  cwd,
  main: 'main',
  preview: 'preview/8081',
  openHeads,
});

test('refuses a fix whose branch was cut from a preview commit', (t) => {
  const { cwd, pr, previewOnly } = repository();
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  // The 2026-11-26 mistake: the fix branch started from a preview commit.
  git(cwd, 'checkout', '-q', '-b', 'fix', previewOnly);
  const fix = commit(cwd, 'fix.txt', 'fix\n', 'fix: the keyboard');
  const [problem] = check([fix], options(cwd, [pr]));
  assert.match(problem, /saving card only on preview/);
  assert.match(problem, /\(merge\)/);
  assert.doesNotMatch(problem, /feat: the open PR/);
  assert.doesNotMatch(problem, /fix: the keyboard/);
  assert.match(problem, /origin\/main/);
});

test('accepts a fix cut from main or stacked on an open PR branch', (t) => {
  const { cwd, pr } = repository();
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  git(cwd, 'checkout', '-q', '-b', 'fix', 'main');
  const fromMain = commit(cwd, 'fix.txt', 'fix\n', 'fix: from main');
  git(cwd, 'checkout', '-q', '-b', 'stacked', 'pr');
  const stacked = commit(cwd, 'more.txt', 'more\n', 'fix: on the PR');
  assert.deepEqual(check([fromMain, stacked], options(cwd, [pr])), []);
});

test('refuses a merge into the fix branch that no PR carries', (t) => {
  const { cwd, pr } = repository();
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  git(cwd, 'checkout', '-q', '-b', 'fix', 'main');
  commit(cwd, 'fix.txt', 'fix\n', 'fix: own work');
  git(cwd, 'merge', '-q', '--no-edit', '--no-ff', 'pr');
  const head = git(cwd, 'rev-parse', 'HEAD');
  const [problem] = check([head], options(cwd, [pr]));
  assert.match(problem, /\(merge\)/);
});

test('lists preview work that no PR or main commit carries', (t) => {
  const { cwd, pr, previewOnly } = repository();
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const listed = () =>
    orphans({ cwd, main: 'main', preview: 'preview/8081', heads: [pr] });
  const [line, ...rest] = listed();
  assert.deepEqual(rest, []);
  assert.match(line, /saving card only on preview$/);
  assert.ok(line.startsWith(previewOnly.slice(0, 7)));
  // Once a PR carries a copy of it, under another commit id, it is no orphan.
  git(cwd, 'checkout', '-q', '-b', 'saving', 'main');
  git(cwd, 'cherry-pick', previewOnly);
  const carried = git(cwd, 'rev-parse', 'HEAD');
  assert.deepEqual(
    orphans({
      cwd,
      main: 'main',
      preview: 'preview/8081',
      heads: [pr, carried],
    }),
    [],
  );
  // A squash merge into main that lists the commit's title carries it too.
  git(cwd, 'checkout', '-q', 'main');
  writeFileSync(join(cwd, 'saving.txt'), 'card, reworked in review\n');
  git(cwd, 'add', 'saving.txt');
  git(
    cwd,
    'commit',
    '-q',
    '-m',
    'feat: saving card (#690)',
    '-m',
    '* feat: saving card only on preview\n* fix: review notes',
  );
  assert.deepEqual(listed(), []);
});

test('drops preview work once preview matches main on every path it changed', (t) => {
  const { cwd, pr } = repository();
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const listed = () =>
    orphans({ cwd, main: 'main', preview: 'preview/8081', heads: [pr] });
  git(cwd, 'checkout', '-q', 'preview/8081');
  // A dev-only switch, dropped by a revert on preview.
  const dev = commit(cwd, 'dev.txt', 'switch\n', 'feat: dev-only switch');
  git(cwd, 'revert', '--no-edit', dev);
  // A first try that a later preview commit replaced, as main now holds it
  // under another title.
  commit(cwd, 'sheet.txt', 'stays open\n', 'fix: keep the sheet open');
  commit(cwd, 'sheet.txt', 'closes\n', 'fix: close the sheet on a pick');
  git(cwd, 'checkout', '-q', 'main');
  commit(cwd, 'sheet.txt', 'closes\n', 'feat: the place sheet (#655)');
  assert.deepEqual(
    listed().map((line) => line.replace(/^\S+ \S+ /, '')),
    ['feat: saving card only on preview'],
  );
  // Work that preview still holds stays listed, under its revert too.
  git(cwd, 'checkout', '-q', 'preview/8081');
  commit(cwd, 'sheet.txt', 'closes, with a tick\n', 'fix: tick on a pick');
  assert.deepEqual(
    listed().map((line) => line.replace(/^\S+ \S+ /, '')),
    [
      'fix: tick on a pick',
      'fix: close the sheet on a pick',
      'fix: keep the sheet open',
      'feat: saving card only on preview',
    ],
  );
});

test('finds the worktree that has preview checked out', (t) => {
  const { cwd } = repository();
  const tree = mkdtempSync(join(tmpdir(), 'preview-tree-'));
  t.after(() => {
    rmSync(cwd, { recursive: true, force: true });
    rmSync(tree, { recursive: true, force: true });
  });
  assert.equal(previewWorktree(cwd), undefined);
  rmSync(tree, { recursive: true, force: true });
  git(cwd, 'worktree', 'add', '-q', tree, 'preview/8081');
  assert.equal(
    git(tree, 'rev-parse', '--show-toplevel'),
    git(previewWorktree(cwd), 'rev-parse', '--show-toplevel'),
  );
});

test('pure rules: foreign commits and orphans', () => {
  const commits = [
    { sha: 'a', merge: false, onPreview: true },
    { sha: 'b', merge: true, onPreview: false },
    { sha: 'c', merge: false, onPreview: false },
    { sha: 'd', merge: false, onPreview: true },
  ];
  assert.deepEqual(
    foreignCommits(commits, new Set(['d'])).map(({ sha }) => sha),
    ['a', 'b'],
  );
  assert.deepEqual(
    orphanCommits(
      [
        { sha: 'x', patchId: '1', subject: 'feat: left behind' },
        { sha: 'y', patchId: '2', subject: 'feat: picked as is' },
        { sha: 'z', patchId: '3', subject: 'feat: reworked in its PR' },
      ],
      new Set(['2']),
      new Set(['feat: reworked in its PR']),
    ),
    ['x'],
  );
});
