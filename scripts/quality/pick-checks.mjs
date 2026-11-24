#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDependencyFile } from './ci-changes.mjs';
import { changedPaths } from './git.mjs';

// Prints the local checks AGENTS.md "Choosing checks" asks for, from the files
// a branch changes: committed since its merge base with `--base` (default
// origin/main), plus uncommitted and untracked files. It runs nothing.
//
//   node scripts/quality/pick-checks.mjs [--base <ref>]
//
// It maps paths to the table's rows. The table classifies behavior, not
// directories, so read the list as the least to run, and add what the change
// itself needs, such as a release gate.

const isDoc = (file) => file.endsWith('.md');
const isTest = (file) => /\.test\.[cm]?[jt]sx?$/.test(file);
const isCode = (file) => /\.[cm]?[jt]sx?$/.test(file);
const under = (prefix) => (file) => file.startsWith(prefix);
const isMobile = under('apps/mobile/');
const isApi = under('apps/api/');
const isContracts = under('packages/contracts/');
// What the root `typecheck` covers beyond one workspace: the contracts build,
// shared TypeScript and lint config, and the journey support.
const isShared = (file) =>
  isContracts(file) ||
  /(^|\/)tsconfig[^/]*\.json$/.test(file) ||
  file === 'eslint.config.mjs' ||
  file.startsWith('e2e/support/');
// The mobile screens a person sees: everything in src but data, the general
// helpers and the developer fixtures, which no screen draws by itself.
const isUserFacing = (file) =>
  /^apps\/mobile\/src\//.test(file) &&
  !isTest(file) &&
  !/^apps\/mobile\/src\/(data|lib|dev)\//.test(file);
// Server behavior, its database and the shared protocol, which `test:db`
// covers. API unit tests alone do not cross it.
const crossesDatabase = (file) =>
  /^apps\/api\/(src|drizzle|scripts)\//.test(file) ||
  /^apps\/api\/tests\/.*\.integration\.test\.ts$/.test(file) ||
  (isContracts(file) && !isTest(file));
const isTooling = (file) =>
  /^(scripts|\.claude\/hooks|sites\/legal)\//.test(file) && isCode(file);

const relative = (prefix, files) =>
  files.map((file) => file.slice(prefix.length));

// `testsFor(file)` lists the node:test files that cover a tooling file.
export function pickChecks(files, { testsFor = () => [] } = {}) {
  const checks = [];
  const add = (command, why) => {
    if (!checks.some((check) => check.command === command))
      checks.push({ command, why });
  };
  if (files.length === 0) return checks;
  // Migrations and images have no Prettier parser, so skip them, not fail.
  const prettier = `pnpm exec prettier --check --ignore-unknown ${files.join(' ')}`;
  if (files.every(isDoc)) {
    add(prettier, 'documentation only');
    add('node --test scripts/quality/doc-links.test.mjs', 'documentation only');
    return checks;
  }

  if (files.some(isDependencyFile))
    add(
      'pnpm run check',
      'dependencies, Expo or native: also the native build and device acceptance the change affects',
    );
  if (files.some(isShared))
    add(
      'pnpm run build:contracts && pnpm run typecheck',
      'contracts, tsconfig, ESLint or e2e/support',
    );

  const mobile = files.filter((file) => isMobile(file) && isCode(file));
  if (mobile.length > 0) {
    add(
      `pnpm --filter @justgo/mobile exec jest --findRelatedTests ${relative('apps/mobile/', mobile).join(' ')}`,
      'mobile tests for the changed files and their consumers',
    );
    add('pnpm --filter @justgo/mobile run typecheck', 'mobile typecheck');
  }
  const api = files.filter((file) => isApi(file) && isCode(file));
  if (api.length > 0) {
    add(
      `pnpm --filter @justgo/api exec vitest related --run --exclude '**/*.integration.test.ts' ${relative('apps/api/', api).join(' ')}`,
      'API unit tests for the changed files and their consumers',
    );
    add('pnpm --filter @justgo/api run typecheck', 'API typecheck');
  }
  const contracts = files.filter((file) => isContracts(file) && isCode(file));
  if (contracts.length > 0)
    add(
      `pnpm --filter @justgo/contracts exec vitest related --run ${relative('packages/contracts/', contracts).join(' ')}`,
      'contract tests for the changed files and their consumers',
    );
  if (files.some(crossesDatabase))
    add(
      'pnpm run db:local && pnpm run db:migrate && pnpm run test:db',
      'API, shared protocol or data: with ownership, replay, failure and migration cases',
    );

  const tooling = files.filter(isTooling);
  if (tooling.length > 0) {
    const tests = [
      ...new Set(
        tooling.flatMap((file) =>
          /\.test\.mjs$/.test(file) ? [file] : testsFor(file),
        ),
      ),
    ];
    add(
      tests.length > 0
        ? `node --test ${tests.join(' ')}`
        : 'pnpm run test:architecture',
      tests.length > 0
        ? 'tests for the changed tooling'
        : 'tooling with no test of its own found',
    );
  }

  const specs = files.filter((file) => /^e2e\/[^/]+\.spec\.ts$/.test(file));
  if (specs.length > 0)
    add(`pnpm run test:journey ${specs.join(' ')}`, 'changed saved journeys');
  if (files.some(isUserFacing))
    add(
      'drive the changed screens with verify-justgo, and run the saved journeys that open them',
      'user-facing mobile change',
    );

  if (files.some(isCode)) add('pnpm run lint', 'lint and dependency direction');
  add(prettier, 'changed-file formatting');
  return checks;
}

// Git paths are relative to the repository root, so every command runs there,
// and the printed checks are meant to run there too.
const root = execFileSync('git', ['rev-parse', '--show-toplevel'], {
  encoding: 'utf8',
}).trim();

const git = (args) =>
  execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: Infinity,
  });

// The node:test files that name a tooling file's basename, such as the tests
// that import `.claude/hooks/no-git-stash.mjs`.
function testsFor(file) {
  const name = file.split('/').pop();
  try {
    return git(['grep', '-l', '-F', name, '--', '*.test.mjs'])
      .split('\n')
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function branchFiles(base) {
  const mergeBase = git(['merge-base', base, 'HEAD']).trim();
  const files = new Set([
    ...changedPaths(`${mergeBase}..HEAD`, root),
    ...changedPaths('HEAD', root),
    ...git(['ls-files', '--others', '--exclude-standard', '-z'])
      .split('\0')
      .filter(Boolean),
  ]);
  // A deleted file has nothing to format or test by path.
  return [...files].filter((file) => existsSync(join(root, file))).sort();
}

function main() {
  const at = process.argv.indexOf('--base');
  const base = at === -1 ? 'origin/main' : process.argv[at + 1];
  const files = branchFiles(base);
  if (files.length === 0) {
    console.info(`No changes against ${base}.`);
    return;
  }
  console.info(
    `${files.length} changed files against ${base}. Run these from ${root}:\n`,
  );
  for (const { command, why } of pickChecks(files, { testsFor }))
    console.info(`# ${why}\n${command}\n`);
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(self))
  main();
