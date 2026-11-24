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
const screen = (by, name, head) => ({
  by,
  screen: name,
  head,
  images: [`${name}.png`],
});

test('reuses a verifier screen only when tests and Markdown alone changed', () => {
  const entries = [screen('verifier', 'settings', 'a')];
  const reuse = (changed) => plan(entries, () => changed).screens[0];
  for (const changed of [
    [],
    ['docs/a.md'],
    ['apps/mobile/src/features/settings/SettingsScreen.test.tsx'],
    ['apps/api/tests/http/a.ts', 'e2e/a.spec.ts'],
  ])
    assert.equal(reuse(changed).reuse, true, changed.join(' '));
  for (const changed of [
    ['apps/mobile/src/features/progress/DayList.tsx'],
    ['apps/mobile/src/theme/colors.ts'],
    ['eslint.config.mjs'],
    ['pnpm-lock.yaml'],
    ['docs/a.md', 'apps/api/src/a.ts'],
  ]) {
    const result = reuse(changed);
    assert.equal(result.reuse, false, changed.join(' '));
    assert.deepEqual(
      result.because,
      changed.filter((file) => !file.endsWith('.md')),
    );
  }
  // The legal pages are built from this Markdown, so it drives again.
  assert.deepEqual(reuse(['docs/legal/PRIVACY_POLICY_DRAFT.md', 'docs/a.md']), {
    ...entries[0],
    reuse: false,
    because: ['docs/legal/PRIVACY_POLICY_DRAFT.md'],
  });
  assert.equal(plan(entries, () => undefined).screens[0].reuse, false);
});

test('builder evidence is never reused, and the newest verifier entry wins', () => {
  const { screens, claimed } = plan(
    [
      screen('builder', 'welcome', 'b'),
      screen('verifier', 'settings', 'a'),
      screen('verifier', 'settings', 'c'),
      screen('builder', 'settings', 'c'),
    ],
    (head) => (head === 'b' ? [] : ['docs/a.md']),
  );
  assert.deepEqual(claimed, ['welcome']);
  assert.deepEqual(
    screens.map(({ head }) => head),
    ['c'],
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
    images: [image],
    head: first,
  });
  assert.match(saved, new RegExp(`pr-7/${first.slice(0, 12)}/verifier/`));
  const second = commit('two.md');
  assert.deepEqual(changedSince(dir, second)(first), ['two.md']);
  assert.equal(changedSince(dir, first)(second), undefined);
  assert.equal(readEntries(root, 7).length, 1);
  const result = spawnSync(
    'node',
    [script, 'reuse', '--pr', '7', '--head', second],
    { cwd: dir, encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^reuse settings/);
  const third = commit('three.ts');
  const again = spawnSync(
    'node',
    [script, 'reuse', '--pr', '7', '--head', third],
    { cwd: dir, encoding: 'utf8' },
  );
  assert.match(again.stdout, /^drive settings again: three\.ts/);
});

test('save refuses bad input and uncommitted code', () => {
  const base = {
    root: '/nowhere',
    pr: 1,
    by: 'verifier',
    screen: 's',
    images: ['x.png'],
    head: 'abc',
  };
  assert.throws(() => save({ ...base, by: 'someone' }), /builder or verifier/);
  assert.throws(() => save({ ...base, screen: 'a b' }), /one word/);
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
    [script, 'save', '--pr', '1', '--by', 'verifier', '--screen', 's', 'x.png'],
    { cwd: dir, encoding: 'utf8' },
  );
  assert.equal(result.status, 2);
  assert.match(result.stderr, /commit first/);
});
