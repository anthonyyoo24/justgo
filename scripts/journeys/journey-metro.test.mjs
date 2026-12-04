import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { journeyServiceUrls } from '../../e2e/support/environment.ts';
const config = new URL('../../apps/mobile/metro.config.mjs', import.meta.url)
  .href;
function load(extra, script) {
  const environment = { ...process.env };
  delete environment.JUSTGO_JOURNEY_FIXTURES;
  delete environment.JUSTGO_JOURNEY_API_PORT;
  delete environment.JUSTGO_JOURNEY_APP_PORT;
  delete environment.JUSTGO_JOURNEY_API_PREFIX;
  delete environment.JUSTGO_JOURNEY_API_TRAILING_SLASH;
  delete environment.VERCEL;
  return execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `const {default:config}=await import(${JSON.stringify(config)});${script}`,
    ],
    { env: { ...environment, ...extra }, encoding: 'utf8', stdio: 'pipe' },
  );
}
test('normal and production Metro builds do not enable journey storage injection', () => {
  for (const NODE_ENV of ['development', 'production'])
    assert.equal(
      load(
        { NODE_ENV },
        `const context={originModulePath:process.cwd()+'/apps/mobile/src/app-support/providers/AppProvider.tsx',resolveRequest:()=>({type:'sourceFile',filePath:'normal'})}; console.log(config.resolver.resolveRequest(context,'../../data/activity/persistence/storage','web').filePath === 'normal' && config.resolver.resolveRequest({...context,originModulePath:process.cwd()+'/apps/mobile/src/data/journal/factory.ts'},'./storage','web').filePath === 'normal' && config.resolver.resolveRequest({...context,originModulePath:process.cwd()+'/apps/mobile/src/app-support/identity/auth/create-managed-identity.ts'},'./managed-auth','web').filePath === 'normal');`,
      ).trim(),
      'true',
    );
});
test('journey Metro refuses missing database guards and production deployment', () => {
  for (const extra of [
    { DATABASE_URL: '', MIGRATION_DATABASE_URL: '' },
    { NODE_ENV: 'production' },
    { VERCEL: '1' },
  ])
    assert.throws(() => load({ JUSTGO_JOURNEY_FIXTURES: '1', ...extra }, ''));
});
const prefix = '/functions/v1/api';
for (const ports of [
  {},
  { JUSTGO_JOURNEY_API_PORT: '3002', JUSTGO_JOURNEY_APP_PORT: '8083' },
  {
    JUSTGO_JOURNEY_API_PORT: '3002',
    JUSTGO_JOURNEY_APP_PORT: '8083',
    JUSTGO_JOURNEY_API_PREFIX: prefix,
  },
  {
    JUSTGO_JOURNEY_API_PORT: '3002',
    JUSTGO_JOURNEY_APP_PORT: '8083',
    JUSTGO_JOURNEY_API_PREFIX: prefix,
    JUSTGO_JOURNEY_API_TRAILING_SLASH: '1',
  },
]) {
  const api = `${journeyServiceUrls(ports).api}${ports.JUSTGO_JOURNEY_API_TRAILING_SLASH ? '/' : ''}`;
  test(`isolated web provider resolves fault adapters at ${api}; iOS gets only the environment and provider, and keeps normal storage`, () => {
    const output = load(
      {
        JUSTGO_JOURNEY_FIXTURES: '1',
        NODE_ENV: 'test',
        DATABASE_URL:
          'postgresql://justgo_runtime:fixture@127.0.0.1:54329/justgo_test',
        MIGRATION_DATABASE_URL:
          'postgresql://justgo_migrator:fixture@127.0.0.1:54329/justgo_test',
        DATABASE_SSL: 'disable',
        ...ports,
        EXPO_PUBLIC_API_URL: api,
      },
      `
 const origin=new URL(${JSON.stringify(new URL('../../apps/mobile/src/app-support/providers/AppProvider.tsx', import.meta.url).href)}).pathname;
 const context={originModulePath:origin,resolveRequest:()=>({type:'sourceFile',filePath:'normal'})};
 console.log(config.resolver.resolveRequest(context,'../../data/activity/persistence/storage','web').filePath.endsWith('test-support/journey-storage.ts'));
 console.log(config.resolver.resolveRequest(context,'../../data/activity/persistence/storage','ios').filePath);
 console.log(config.resolver.resolveRequest({...context,originModulePath:'another'},'../../data/activity/persistence/storage','web').filePath);
 console.log(config.resolver.resolveRequest(context,'expo/virtual/env','web').filePath.endsWith('test-support/journey-environment.ts'));
 console.log(config.resolver.resolveRequest(context,'expo/virtual/env','ios').filePath.endsWith('test-support/journey-environment.ts'));
 console.log(config.resolver.resolveRequest(context,'expo/virtual/env','android').filePath);
 const journalContext={...context,originModulePath:process.cwd()+'/apps/mobile/src/data/journal/factory.ts'};
 console.log(config.resolver.resolveRequest(journalContext,'./storage','web').filePath.endsWith('test-support/journey-local-journal.ts'));
 console.log(config.resolver.resolveRequest(journalContext,'./storage','ios').filePath);
 console.log(config.resolver.resolveRequest(context,'./storage','web').filePath);
 const authContext={...context,originModulePath:process.cwd()+'/apps/mobile/src/app-support/identity/auth/create-managed-identity.ts'};
 console.log(config.resolver.resolveRequest(authContext,'./managed-auth','web').filePath.endsWith('test-support/journey-managed-auth.ts'));
 console.log(config.resolver.resolveRequest(authContext,'./managed-auth','ios').filePath.endsWith('test-support/journey-native-managed-auth.ts'));
 console.log(config.resolver.resolveRequest(authContext,'./managed-auth','android').filePath);
 console.log(config.resolver.resolveRequest(context,'./managed-auth','web').filePath);
 console.log(config.resolver.resolveRequest(context,'../billing/superwall','web').filePath.endsWith('test-support/journey-billing.ts'));
 console.log(config.resolver.resolveRequest(context,'../billing/superwall','ios').filePath);
 console.log(config.resolver.resolveRequest({...context,originModulePath:'another'},'../billing/superwall','web').filePath);
 `,
    );
    assert.equal(
      output.trim(),
      'true\nnormal\nnormal\ntrue\ntrue\nnormal\ntrue\nnormal\nnormal\ntrue\ntrue\nnormal\nnormal\ntrue\nnormal\nnormal',
    );
  });
}
for (const api of ['https://hosted.example', 'http://127.0.0.1:3000']) {
  test(`journey Metro rejects ${api} when configured for another loopback API`, () => {
    assert.throws(
      () =>
        load(
          {
            JUSTGO_JOURNEY_FIXTURES: '1',
            NODE_ENV: 'test',
            DATABASE_URL:
              'postgresql://justgo_runtime:fixture@127.0.0.1:54329/justgo_test',
            MIGRATION_DATABASE_URL:
              'postgresql://justgo_migrator:fixture@127.0.0.1:54329/justgo_test',
            DATABASE_SSL: 'disable',
            JUSTGO_JOURNEY_API_PORT: '3002',
            JUSTGO_JOURNEY_APP_PORT: '8083',
            EXPO_PUBLIC_API_URL: api,
          },
          '',
        ),
      (error) =>
        error instanceof Error &&
        'stderr' in error &&
        String(error.stderr).includes(
          'Journey fixtures require the isolated loopback API URL',
        ),
    );
  });
}
for (const [configured, api, slash] of [
  [prefix, `https://hosted.example${prefix}/`, '1'],
  [prefix, `http://localhost:3002${prefix}/`, '1'],
  [prefix, `http://127.0.0.1:3002${prefix}`, '1'],
  [prefix, `http://127.0.0.1:3002${prefix}//`, '1'],
  [prefix, `http://127.0.0.1:3002${prefix}/`, 'true'],
  [prefix, `https://hosted.example${prefix}`],
  [prefix, `http://hosted.example:3002${prefix}`],
  [prefix, `http://127.0.0.1:3002@hosted.example${prefix}`],
  [prefix, `http://localhost:3002${prefix}`],
  [prefix, 'http://127.0.0.1:3002'],
  [prefix, `http://127.0.0.1:3002${prefix}x`],
  [prefix, `http://127.0.0.1:3002${prefix}/`],
  [undefined, `http://127.0.0.1:3002${prefix}`],
  [`@hosted.example${prefix}`, `http://127.0.0.1:3002@hosted.example${prefix}`],
]) {
  test(`journey Metro rejects ${api} when the fixture API prefix is ${configured ?? 'unset'} and the trailing slash is ${slash ?? 'unset'}`, () => {
    assert.throws(
      () =>
        load(
          {
            JUSTGO_JOURNEY_FIXTURES: '1',
            NODE_ENV: 'test',
            DATABASE_URL:
              'postgresql://justgo_runtime:fixture@127.0.0.1:54329/justgo_test',
            MIGRATION_DATABASE_URL:
              'postgresql://justgo_migrator:fixture@127.0.0.1:54329/justgo_test',
            DATABASE_SSL: 'disable',
            JUSTGO_JOURNEY_API_PORT: '3002',
            JUSTGO_JOURNEY_APP_PORT: '8083',
            ...(configured ? { JUSTGO_JOURNEY_API_PREFIX: configured } : {}),
            ...(slash ? { JUSTGO_JOURNEY_API_TRAILING_SLASH: slash } : {}),
            EXPO_PUBLIC_API_URL: api,
          },
          '',
        ),
      (error) =>
        error instanceof Error &&
        'stderr' in error &&
        /Journey fixtures require (the isolated loopback API URL|a plain API path prefix)/.test(
          String(error.stderr),
        ),
    );
  });
}
