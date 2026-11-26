import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { pickChecks } from './pick-checks.mjs';

const commands = (files, options) =>
  pickChecks(files, options).map(({ command }) => command);

test('documentation only asks for formatting and doc links', () => {
  assert.deepEqual(commands(['docs/a.md', 'AGENTS.md']), [
    'pnpm exec prettier --check --ignore-unknown docs/a.md AGENTS.md',
    'node --test scripts/quality/doc-links.test.mjs',
  ]);
});

test('a mobile screen change asks for related tests, typecheck, a drive, lint and format', () => {
  const file = 'apps/mobile/src/features/settings/SettingsScreen.tsx';
  assert.deepEqual(commands([file]), [
    'pnpm --filter @justgo/mobile exec jest --findRelatedTests src/features/settings/SettingsScreen.tsx',
    'pnpm --filter @justgo/mobile run typecheck',
    'drive the changed screens with verify-justgo, and run the saved journeys that open them',
    'pnpm run lint',
    `pnpm exec prettier --check --ignore-unknown ${file}`,
  ]);
});

test('mobile data, helpers and tests ask for no drive', () => {
  for (const file of [
    'apps/mobile/src/data/journal/storage.ts',
    'apps/mobile/src/lib/telemetry.ts',
    'apps/mobile/src/features/settings/SettingsScreen.test.tsx',
  ])
    assert.ok(
      !commands([file]).some((command) => command.includes('verify-justgo')),
      file,
    );
});

test('API source crosses the database boundary and API unit tests do not', () => {
  const source = commands(['apps/api/src/http/bearer.ts']);
  assert.ok(
    source.includes(
      "pnpm --filter @justgo/api exec vitest related --run --exclude '**/*.integration.test.ts' src/http/bearer.ts",
    ),
  );
  assert.ok(source.includes('pnpm --filter @justgo/api run typecheck'));
  assert.ok(source.some((command) => command.endsWith('pnpm run test:db')));
  assert.ok(
    !commands(['apps/api/tests/http/bearer.test.ts']).some((command) =>
      command.endsWith('test:db'),
    ),
  );
  assert.ok(
    commands(['apps/api/tests/data-sync/sync.integration.test.ts']).some(
      (command) => command.endsWith('test:db'),
    ),
  );
  assert.ok(
    commands(['apps/api/drizzle/0031_x.sql']).some((command) =>
      command.endsWith('test:db'),
    ),
  );
});

test('contracts, tsconfig, ESLint and journey support ask for the root typecheck', () => {
  for (const file of [
    'packages/contracts/src/access.ts',
    'apps/mobile/tsconfig.json',
    'eslint.config.mjs',
    'e2e/support/fixtures.ts',
  ])
    assert.ok(
      commands([file]).includes(
        'pnpm run build:contracts && pnpm run typecheck',
      ),
      file,
    );
  assert.ok(
    commands(['packages/contracts/src/access.ts']).some((command) =>
      command.endsWith('test:db'),
    ),
  );
});

test('the root typecheck replaces the workspace typechecks it covers', () => {
  const picked = commands([
    'packages/contracts/src/access.ts',
    'apps/mobile/src/lib/a.ts',
    'apps/api/src/a.ts',
  ]);
  assert.ok(picked.includes('pnpm run build:contracts && pnpm run typecheck'));
  assert.ok(
    !picked.some(
      (command) =>
        command.endsWith('run typecheck') && command.includes('--filter'),
    ),
  );
});

test('code with Markdown also asks for the doc links', () => {
  assert.ok(
    commands(['apps/api/src/a.ts', 'docs/a.md']).includes(
      'node --test scripts/quality/doc-links.test.mjs',
    ),
  );
});

test('printed paths are quoted for the shell', () => {
  const [prettier] = commands(["docs/it's a.md", 'docs/b.md']);
  assert.equal(
    prettier,
    "pnpm exec prettier --check --ignore-unknown 'docs/it'\\''s a.md' docs/b.md",
  );
  assert.ok(
    commands(['apps/mobile/src/app/(tabs)/index.tsx'])[0].endsWith(
      "'src/app/(tabs)/index.tsx'",
    ),
  );
});

test('dependencies and native files ask for the full check', () => {
  for (const file of [
    'pnpm-lock.yaml',
    'apps/mobile/package.json',
    'apps/mobile/app.config.ts',
  ])
    assert.equal(commands([file])[0], 'pnpm run check', file);
});

test('tooling asks for the tests that cover it', () => {
  assert.ok(
    commands(['.claude/hooks/no-git-stash.mjs'], {
      testsFor: () => ['scripts/quality/no-git-stash-hook.test.mjs'],
    }).includes('node --test scripts/quality/no-git-stash-hook.test.mjs'),
  );
  assert.ok(
    commands(['scripts/quality/x.test.mjs']).includes(
      'node --test scripts/quality/x.test.mjs',
    ),
  );
  assert.ok(
    commands(['scripts/quality/lonely.mjs']).includes(
      'pnpm run test:architecture',
    ),
  );
});

test('changed journeys are named', () => {
  assert.ok(
    commands(['e2e/local-flow.spec.ts']).includes(
      'pnpm run test:journey e2e/local-flow.spec.ts',
    ),
  );
});

test('no changes ask for nothing', () => {
  assert.deepEqual(commands([]), []);
});

test('the script reads the branch and prints commands', () => {
  const script = fileURLToPath(new URL('./pick-checks.mjs', import.meta.url));
  const result = spawnSync('node', [script, '--base', 'HEAD'], {
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /changed files against HEAD|No changes/);
});

test('the printed formatting check passes on a migration and an image', () => {
  const [{ command }] = pickChecks([
    'apps/api/drizzle/0000_foundation.sql',
    'apps/mobile/assets/brand/justgo-app-icon.png',
  ]).filter(({ command }) => command.includes('prettier'));
  const result = spawnSync('sh', ['-c', command], {
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
});

test('the script reads the same files from a subdirectory', () => {
  const script = fileURLToPath(new URL('./pick-checks.mjs', import.meta.url));
  const probe = `scripts/quality/.pick-checks-probe-${process.pid}.txt`;
  const repo = fileURLToPath(new URL('../..', import.meta.url));
  writeFileSync(join(repo, probe), 'probe\n');
  try {
    const read = (cwd) =>
      spawnSync('node', [script, '--base', 'HEAD'], {
        cwd: join(repo, cwd),
        encoding: 'utf8',
      }).stdout;
    const fromRoot = read('.');
    assert.match(fromRoot, new RegExp(probe.replaceAll('.', '\\.')));
    assert.equal(read('apps/mobile'), fromRoot);
  } finally {
    rmSync(join(repo, probe));
  }
});
