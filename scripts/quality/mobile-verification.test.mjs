import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const rootPackage = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url)),
);
const mobilePackage = JSON.parse(
  readFileSync(new URL('../../apps/mobile/package.json', import.meta.url)),
);

function commandFixture(t, executable, source) {
  const directory = mkdtempSync(join(tmpdir(), 'justgo-mobile-verification-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const record = join(directory, 'calls.json');
  writeFileSync(
    join(directory, executable),
    `#!${process.execPath}\n${source}`,
    {
      mode: 0o755,
    },
  );
  const env = {
    ...process.env,
    PATH: `${directory}:${process.env.PATH}`,
    JUSTGO_VERIFICATION_RECORD: record,
  };
  for (const name of Object.keys(env))
    if (name.startsWith('EXPO_')) delete env[name];
  return { directory, record, env };
}

test('workspace verification stops before building when mobile dependency checks fail', (t) => {
  const fixture = commandFixture(
    t,
    'pnpm',
    `const fs = require('node:fs');
const path = process.env.JUSTGO_VERIFICATION_RECORD;
const calls = fs.existsSync(path) ? JSON.parse(fs.readFileSync(path)) : [];
const args = process.argv.slice(2);
calls.push(args);
fs.writeFileSync(path, JSON.stringify(calls));
process.exit(args.includes('doctor') ? 17 : 0);
`,
  );
  const result = spawnSync('/bin/sh', ['-c', rootPackage.scripts.check], {
    cwd: fixture.directory,
    env: fixture.env,
    encoding: 'utf8',
  });
  assert.equal(result.status, 17, result.stderr);
  assert.deepEqual(JSON.parse(readFileSync(fixture.record)), [
    ['--filter', '@justgo/mobile', 'run', 'doctor'],
  ]);
});

test('mobile doctor runs every live check, refreshes version metadata and preserves a failed validation result', (t) => {
  const fixture = commandFixture(
    t,
    'expo-doctor',
    `require('node:fs').writeFileSync(process.env.JUSTGO_VERIFICATION_RECORD,
  JSON.stringify({ args: process.argv.slice(2), env: Object.fromEntries(
    Object.entries(process.env).filter(([name]) => name.startsWith('EXPO_'))) }));
process.exit(19);
`,
  );
  const result = spawnSync('/bin/sh', ['-c', mobilePackage.scripts.doctor], {
    cwd: fixture.directory,
    env: fixture.env,
    encoding: 'utf8',
  });
  assert.equal(result.status, 19, result.stderr);
  assert.deepEqual(JSON.parse(readFileSync(fixture.record)), {
    args: [],
    env: { EXPO_NO_CACHE: '1', EXPO_NO_DOTENV: '1' },
  });
  assert.equal(
    mobilePackage.expo?.doctor,
    undefined,
    'Fix the Expo Doctor finding instead of adding expo.doctor exclusions',
  );
  assert.equal(
    mobilePackage.expo?.install?.exclude,
    undefined,
    'Align the dependency instead of adding expo.install.exclude',
  );
});

test('mobile doctor clears skip variables a shell exported and keeps the directory opt-in', (t) => {
  const fixture = commandFixture(
    t,
    'expo-doctor',
    `require('node:fs').writeFileSync(process.env.JUSTGO_VERIFICATION_RECORD,
  JSON.stringify(Object.fromEntries(
    Object.entries(process.env).filter(([name]) => name.startsWith('EXPO_')))));
`,
  );
  const result = spawnSync('/bin/sh', ['-c', mobilePackage.scripts.doctor], {
    cwd: fixture.directory,
    env: {
      ...fixture.env,
      EXPO_OFFLINE: '1',
      EXPO_NO_DEPENDENCY_VALIDATION: '1',
      EXPO_DOCTOR_SKIP_DEPENDENCY_VERSION_CHECK: '1',
      EXPO_DOCTOR_WARN_ON_NETWORK_ERRORS: '1',
      EXPO_DOCTOR_ENABLE_DIRECTORY_CHECK: '1',
      EXPO_NO_DOTENV: '0',
    },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(readFileSync(fixture.record)), {
    EXPO_DOCTOR_ENABLE_DIRECTORY_CHECK: '1',
    EXPO_NO_CACHE: '1',
    EXPO_NO_DOTENV: '1',
  });
});

test('mobile singleton overrides and the lockfile agree with declared versions', () => {
  const workspace = readFileSync(
    new URL('../../pnpm-workspace.yaml', import.meta.url),
    'utf8',
  );
  const lock = readFileSync(
    new URL('../../pnpm-lock.yaml', import.meta.url),
    'utf8',
  );
  const importerStart = lock.indexOf('\n  apps/mobile:\n');
  assert.ok(importerStart > 0, 'mobile importer');
  const importer = lock.slice(
    importerStart,
    lock.indexOf('\n\n', importerStart),
  );
  for (const name of ['react', 'react-dom', 'react-native', 'test-renderer']) {
    const declared =
      mobilePackage.dependencies[name] ?? mobilePackage.devDependencies[name];
    assert.match(
      workspace,
      new RegExp(`^  ${name}: ${declared}$`, 'm'),
      `${name} override`,
    );
    assert.match(
      importer,
      new RegExp(
        `\\n      ${name}:\\n        specifier: ${declared}\\n        version: ${declared}[(\\n]`,
      ),
      `${name} workspace lock`,
    );
    const locked = [
      ...lock.matchAll(new RegExp(`^  ${name}@([^:(]+)[:(]`, 'gm')),
    ].map((match) => match[1]);
    assert.ok(locked.length > 0, `${name} locked`);
    assert.deepEqual(
      new Set(locked),
      new Set([declared]),
      `${name} resolution`,
    );
  }
});
