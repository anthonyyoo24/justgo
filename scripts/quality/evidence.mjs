#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { changedPaths } from './git.mjs';

// Drive evidence that later rounds can reuse. A verifier saves each screen it
// drove with the head it ran on and the paths the screen depends on:
//
//   node scripts/quality/evidence.mjs save --pr <n> --by verifier \
//     --screen settings --paths apps/mobile/src/features/settings/ <images...>
//
// A fresh verifier on a later fix round asks which screens it must drive again:
//
//   node scripts/quality/evidence.mjs reuse --pr <n>
//
// A screen is reused only when an earlier verifier saved it and no changed file
// since that head sits under its paths or under the shared UI below. Builder
// evidence (`--by builder`) shows which screens the change claims, but it is
// never reused, because a verdict rests on what a verifier saw itself.
// Evidence lives in the main checkout's ignored `.local/evidence/`, so every
// worktree on this Mac shares it. Another Mac has none, and drives everything.

// A change here can move any screen, so it invalidates all saved evidence.
export const sharedUi = [
  'apps/mobile/src/components/',
  'apps/mobile/src/theme/',
  'apps/mobile/src/platform/',
  'apps/mobile/src/app/_layout.tsx',
  'apps/mobile/src/app-support/providers/',
  'apps/mobile/assets/',
  'apps/mobile/app.config.ts',
  'apps/mobile/package.json',
  'pnpm-lock.yaml',
];

// A path names a file or a folder, with or without its trailing slash.
const under = (file, path) => {
  const bare = path.replace(/\/+$/, '');
  return file === bare || file.startsWith(`${bare}/`);
};

// For each screen, the newest verifier entry decides. It is reused when no
// changed file touches its paths or the shared UI, and driven again otherwise.
export function plan(entries, changedFor) {
  const latest = new Map();
  for (const entry of entries)
    if (entry.by === 'verifier') latest.set(entry.screen, entry);
  const claimed = [
    ...new Set(entries.filter((e) => e.by === 'builder').map((e) => e.screen)),
  ].filter((screen) => !latest.has(screen));
  const screens = [...latest.values()].map((entry) => {
    const changed = changedFor(entry.head);
    if (changed === undefined)
      return { ...entry, reuse: false, because: ['its head is not on the PR'] };
    const because = changed.filter((file) =>
      [...entry.paths, ...sharedUi].some((path) => under(file, path)),
    );
    return { ...entry, reuse: because.length === 0, because };
  });
  return { screens, claimed };
}

const git = (args, cwd) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

export function evidenceRoot(cwd = process.cwd()) {
  const common = git(
    ['rev-parse', '--path-format=absolute', '--git-common-dir'],
    cwd,
  );
  return join(dirname(common), '.local', 'evidence');
}

const manifestOf = (root, pr) => join(root, `pr-${pr}`, 'manifest.json');

export function readEntries(root, pr) {
  const file = manifestOf(root, pr);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
}

export function save({ root, pr, by, screen, paths, images, head }) {
  if (!['builder', 'verifier'].includes(by))
    throw new Error('--by is builder or verifier');
  if (!/^\w[\w.-]*$/.test(screen))
    throw new Error('--screen is one word, such as settings-data');
  if (paths.length === 0)
    throw new Error('--paths names the files or folders the screen uses');
  if (images.length === 0) throw new Error('name the screenshots to save');
  const names = images.map((image) => basename(image));
  if (new Set(names).size !== names.length)
    throw new Error('two screenshots share a file name; rename one');
  const missing = images.find((image) => !existsSync(image));
  if (missing) throw new Error(`no such screenshot: ${missing}`);
  const folder = join(root, `pr-${pr}`, head.slice(0, 12), by, screen);
  mkdirSync(folder, { recursive: true });
  const saved = images.map((image) => {
    const target = join(folder, basename(image));
    copyFileSync(image, target);
    return target;
  });
  const entries = readEntries(root, pr);
  entries.push({
    head,
    by,
    screen,
    paths,
    images: saved,
    savedAt: new Date().toISOString(),
  });
  writeFileSync(manifestOf(root, pr), `${JSON.stringify(entries, null, 2)}\n`);
  return saved;
}

// The files changed from a saved head to the PR head, or undefined when the
// saved head is not an ancestor of it, such as after a force-push.
export function changedSince(cwd, prHead) {
  return (head) => {
    try {
      git(['merge-base', '--is-ancestor', head, prHead], cwd);
    } catch {
      return undefined;
    }
    return changedPaths(`${head}..${prHead}`, cwd);
  };
}

function options(argv) {
  const found = { paths: [], images: [] };
  for (let at = 0; at < argv.length; at += 1) {
    const word = argv[at];
    if (word === '--pr') found.pr = Number(argv[(at += 1)]);
    else if (word === '--by') found.by = argv[(at += 1)];
    else if (word === '--screen') found.screen = argv[(at += 1)];
    else if (word === '--head') found.head = argv[(at += 1)];
    else if (word === '--paths')
      found.paths.push(...argv[(at += 1)].split(',').filter(Boolean));
    else if (word.startsWith('--')) throw new Error(`unknown option: ${word}`);
    else found.images.push(resolve(word));
  }
  if (!Number.isInteger(found.pr) || found.pr < 1)
    throw new Error('--pr <number> is required');
  return found;
}

function main() {
  const [command, ...rest] = process.argv.slice(2);
  const found = options(rest);
  const root = evidenceRoot();
  if (command === 'save') {
    if (git(['status', '--porcelain', '--untracked-files=no']))
      throw new Error(
        'commit first: evidence must show a head, not uncommitted code',
      );
    const head = git(['rev-parse', 'HEAD']);
    for (const file of save({ ...found, root, head }))
      console.info(`saved ${file}`);
    return;
  }
  if (command !== 'reuse') throw new Error('use save or reuse');
  let prHead = found.head;
  if (!prHead) {
    prHead = execFileSync(
      'gh',
      ['pr', 'view', String(found.pr), '--json', 'headRefOid'],
      { encoding: 'utf8' },
    );
    prHead = JSON.parse(prHead).headRefOid;
    git(['fetch', '-q', 'origin', prHead]);
  }
  const { screens, claimed } = plan(
    readEntries(root, found.pr),
    changedSince(process.cwd(), prHead),
  );
  if (screens.length === 0)
    console.info('No verifier evidence saved here. Drive every screen.');
  for (const screen of screens)
    console.info(
      screen.reuse
        ? `reuse ${screen.screen}: nothing it uses changed since ${screen.head.slice(0, 12)}\n  ${screen.images.join('\n  ')}`
        : `drive ${screen.screen} again: ${screen.because.join(', ')}`,
    );
  for (const screen of claimed)
    console.info(`drive ${screen}: only the builder saved it`);
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(self)) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`evidence: ${error.message}\n`);
    process.exit(2);
  }
}
