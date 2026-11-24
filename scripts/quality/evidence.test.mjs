import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  changedSince,
  evidenceRoot,
  plan,
  readEntries,
  save,
} from './evidence.mjs';

const script = fileURLToPath(new URL('./evidence.mjs', import.meta.url));
const screen = (by, name, head, paths) => ({
  by,
  screen: name,
  head,
  paths,
  images: [`${name}.png`],
});

test('reuses a verifier screen only when nothing it uses changed', () => {
  const entries = [
    screen('verifier', 'settings', 'a', ['apps/mobile/src/features/settings/']),
    screen('verifier', 'progress', 'a', ['apps/mobile/src/features/progress/']),
  ];
  const { screens } = plan(entries, () => [
    'apps/mobile/src/features/progress/DayList.tsx',
    'docs/a.md',
  ]);
  assert.deepEqual(
    screens.map(({ screen: name, reuse }) => [name, reuse]),
    [
      ['settings', true],
      ['progress', false],
    ],
  );
  assert.deepEqual(screens[1].because, [
    'apps/mobile/src/features/progress/DayList.tsx',
  ]);
});

test('a shared UI change or a rewritten head drives every screen again', () => {
  const entries = [
    screen('verifier', 'settings', 'a', ['apps/mobile/src/features/settings/']),
  ];
  for (const changed of [
    ['apps/mobile/src/theme/colors.ts'],
    ['apps/mobile/src/components/Button.tsx'],
    ['pnpm-lock.yaml'],
  ])
    assert.equal(plan(entries, () => changed).screens[0].reuse, false);
  assert.equal(plan(entries, () => undefined).screens[0].reuse, false);
});

test('builder evidence is never reused, and the newest verifier entry wins', () => {
  const { screens, claimed } = plan(
    [
      screen('builder', 'welcome', 'b', ['apps/mobile/src/app-support/']),
      screen('verifier', 'settings', 'a', ['x/']),
      screen('verifier', 'settings', 'c', ['y/']),
      screen('builder', 'settings', 'c', ['y/']),
    ],
    () => [],
  );
  assert.deepEqual(claimed, ['welcome']);
  assert.deepEqual(
    screens.map(({ head }) => head),
    ['c'],
  );
  const file = plan([screen('verifier', 's', 'a', ['apps/a.ts'])], () => [
    'apps/a.tsx',
  ]);
  assert.equal(file.screens[0].reuse, true, 'a file path matches exactly');
  for (const path of [
    'apps/mobile/src/features/settings',
    'apps/mobile/src/features/settings/',
  ])
    assert.equal(
      plan([screen('verifier', 's', 'a', [path])], () => [
        'apps/mobile/src/features/settings/A.tsx',
      ]).screens[0].reuse,
      false,
      `${path} covers the files in the folder`,
    );
});

function repo() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'evidence-')));
  const git = (...args) =>
    execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'Test');
  const commit = (file) => {
    writeFileSync(join(dir, file.replaceAll('/', '-')), file);
    git('add', file.replaceAll('/', '-'));
    git('commit', '-q', '-m', file);
    return git('rev-parse', 'HEAD');
  };
  return { dir, git, commit };
}

test('save keeps screenshots by head and reuse reads them back', () => {
  const { dir, commit } = repo();
  const first = commit('one');
  const image = join(dir, 'shot.png');
  writeFileSync(image, 'png');
  const root = evidenceRoot(dir);
  assert.equal(root, join(dir, '.local', 'evidence'));
  const [saved] = save({
    root,
    pr: 7,
    by: 'verifier',
    screen: 'settings',
    paths: ['one-'],
    images: [image],
    head: first,
  });
  assert.match(saved, new RegExp(`pr-7/${first.slice(0, 12)}/verifier/`));
  const second = commit('two');
  assert.deepEqual(changedSince(dir, second)(first), ['two']);
  assert.equal(changedSince(dir, first)(second), undefined);
  assert.equal(readEntries(root, 7).length, 1);
  const result = spawnSync(
    'node',
    [script, 'reuse', '--pr', '7', '--head', second],
    { cwd: dir, encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^reuse settings/);
});

test('save refuses bad input and uncommitted code', () => {
  const base = {
    root: '/nowhere',
    pr: 1,
    by: 'verifier',
    screen: 's',
    paths: ['a/'],
    images: ['x.png'],
    head: 'abc',
  };
  assert.throws(() => save({ ...base, by: 'someone' }), /builder or verifier/);
  assert.throws(() => save({ ...base, screen: 'a b' }), /one word/);
  assert.throws(() => save({ ...base, paths: [] }), /--paths/);
  assert.throws(() => save({ ...base, images: [] }), /screenshots/);
  assert.throws(() => save({ ...base, screen: '..' }), /one word/);
  assert.throws(
    () => save({ ...base, images: ['a/x.png', 'b/x.png'] }),
    /share a file name/,
  );
  assert.throws(() => save({ ...base }), /no such screenshot/);
  const { dir, commit } = repo();
  commit('one');
  writeFileSync(join(dir, 'one'), 'changed');
  const result = spawnSync(
    'node',
    [
      script,
      'save',
      '--pr',
      '1',
      '--by',
      'verifier',
      '--screen',
      's',
      '--paths',
      'a/',
      'x.png',
    ],
    { cwd: dir, encoding: 'utf8' },
  );
  assert.equal(result.status, 2);
  assert.match(result.stderr, /commit first/);
});
