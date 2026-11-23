import assert from 'node:assert/strict';
import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after } from 'node:test';
import { ESLint } from 'eslint';

const root = fileURLToPath(new URL('../../', import.meta.url));
const eslint = new ESLint({ cwd: root });
const production = 'apps/mobile/src/components/PrimaryButton.tsx';
const tests = 'apps/mobile/src/components/PrimaryButton.test.tsx';

const cases = [
  [
    '@typescript-eslint/switch-exhaustiveness-check',
    "export function choose(value: 'a' | 'b') { switch (value) { case 'a': return 1; } }",
  ],
  ['@typescript-eslint/only-throw-error', "throw 'private transport text';"],
  [
    '@typescript-eslint/no-unnecessary-type-assertion',
    'export function unchanged(value: string) { return value as string; }',
  ],
  [
    '@typescript-eslint/no-redundant-type-constituents',
    "export type Value = string | 'literal';",
  ],
  [
    '@typescript-eslint/no-deprecated',
    '/** @deprecated Use current(). */ function legacy() { return 1; } export const value = legacy();',
  ],
  [
    '@typescript-eslint/no-non-null-assertion',
    'export function unsafe(value?: string) { return value!; }',
    production,
    1,
  ],
  [
    'react-x/no-missing-key',
    'export function Example() { return [1, 2].map(value => <Text>{value}</Text>); }',
  ],
  [
    'react-x/no-duplicate-key',
    'export function Example() { return [<Text key="same" />, <Text key="same" />]; }',
  ],
  [
    'react-x/no-nested-component-definitions',
    'export function Example() { function Child() { return <Text />; } return <Child />; }',
  ],
  [
    'react-x/no-leaked-conditional-rendering',
    'export function Example({ count }: { count: number }) { return <>{count && <Text />}</>; }',
  ],
  [
    'testing-library/await-async-queries',
    "import { render } from '@testing-library/react-native'; const screen = render(<Text />); screen.findByText('Ready');",
    tests,
  ],
  [
    'testing-library/await-async-utils',
    "import { waitFor } from '@testing-library/react-native'; waitFor(() => {});",
    tests,
  ],
  [
    'testing-library/no-await-sync-queries',
    "import { render } from '@testing-library/react-native'; async function check() { const screen = render(<Text />); await screen.getByText('Ready'); }",
    tests,
  ],
  [
    'testing-library/no-promise-in-fire-event',
    "import { fireEvent, render } from '@testing-library/react-native'; const screen = render(<Text />); fireEvent.press(screen.findByRole('button'));",
    tests,
  ],
  [
    'no-restricted-imports',
    "import { getRandomBytes } from 'expo-crypto'; export const secret = getRandomBytes(32);",
  ],
  [
    'no-restricted-imports',
    "import * as Crypto from 'expo-crypto'; export const secret = Crypto.getRandomBytesAsync(32);",
  ],
  [
    'no-restricted-imports',
    "import { getRandomValues } from 'expo-crypto'; export const secret = getRandomValues(new Uint8Array(16));",
  ],
  ...[
    production,
    'apps/mobile/src/app-support/identity/random-secret.ts',
    'apps/mobile/src/app-support/diagnostics/start.ts',
    'apps/mobile/src/features/progress/day-details/DaySheet.tsx',
  ].flatMap((filePath) => [
    [
      'no-restricted-imports',
      "import { SafeAreaProvider } from 'react-native-safe-area-context'; export const Root = SafeAreaProvider;",
      filePath,
    ],
    [
      'no-restricted-imports',
      "import { persist } from 'zustand/middleware'; export const middleware = persist;",
      filePath,
    ],
  ]),
  [
    'no-restricted-imports',
    "import { createJSONStorage } from 'zustand/middleware'; export const storage = createJSONStorage;",
  ],
  [
    'no-restricted-imports',
    "export { FlatList } from 'react-native';",
    'apps/mobile/src/features/progress/day-details/DaySheet.tsx',
  ],
  ...[
    'apps/mobile/src/features/progress/day-details/DaySheet.tsx',
    'apps/mobile/src/features/progress/day-details/entries/DayEntryList.tsx',
  ].flatMap((filePath) => [
    [
      'no-restricted-imports',
      "import { FlatList } from 'react-native'; export const List = FlatList;",
      filePath,
    ],
    [
      'no-restricted-imports',
      "import { getRandomBytes } from 'expo-crypto'; export const secret = getRandomBytes(32);",
      filePath,
    ],
    [
      'no-restricted-imports',
      "import { FlatList } from 'react-native-gesture-handler'; export const List = FlatList;",
      filePath,
    ],
    [
      'no-restricted-properties',
      "import Animated from 'react-native-reanimated'; export const List = Animated.FlatList;",
      filePath,
    ],
    [
      'no-restricted-properties',
      "import { Animated } from 'react-native'; export const List = Animated.FlatList;",
      filePath,
    ],
    [
      'no-restricted-properties',
      "import Reanimated from 'react-native-reanimated'; export const { FlatList } = Reanimated;",
      filePath,
    ],
    [
      'no-restricted-properties',
      "const { FlatList } = require('react-native-gesture-handler'); export const List = FlatList;",
      filePath,
    ],
    ...['SectionList', 'VirtualizedList', 'VirtualizedSectionList'].map(
      (list) => [
        'no-restricted-imports',
        `import { ${list} } from 'react-native'; export const List = ${list};`,
        filePath,
      ],
    ),
    [
      'no-restricted-imports',
      "import { LegacyFlatList } from 'react-native-gesture-handler'; export const List = LegacyFlatList;",
      filePath,
    ],
    [
      'no-restricted-properties',
      "import { Animated } from 'react-native'; export const List = Animated.SectionList;",
      filePath,
    ],
    [
      'no-restricted-properties',
      "const { VirtualizedList } = require('react-native'); export const List = VirtualizedList;",
      filePath,
    ],
    ...[
      "import { Animated } from 'react-native'; export const List = () => <Animated.SectionList sections={[]} renderItem={() => null} />;",
      "import Animated from 'react-native-reanimated'; export const List = () => <Animated.FlatList data={[]} renderItem={() => null} />;",
      "import * as RN from 'react-native'; export const List = () => <RN.VirtualizedList data={[]} renderItem={() => null} />;",
    ].map((source) => ['no-restricted-syntax', source, filePath]),
    ...[
      "import { VirtualizedList } from '@react-native/virtualized-lists'; export const List = VirtualizedList;",
      "import FlatList from 'react-native/Libraries/Lists/FlatList'; export const List = FlatList;",
      // #384: Animated list components and the web build of the same lists.
      "import AnimatedFlatList from 'react-native/Libraries/Animated/components/AnimatedFlatList'; export const List = AnimatedFlatList;",
      "import AnimatedSectionList from 'react-native/Libraries/Animated/components/AnimatedSectionList'; export const List = AnimatedSectionList;",
      "import { FlatList } from 'react-native-web'; export const List = FlatList;",
    ].map((source) => ['no-restricted-imports', source, filePath]),
    // The JSX list ban replaces the route and feature syntax bans unless it repeats them.
    ...[
      "import { useQuery } from '@tanstack/react-query'; export const useRead = () => useQuery({ queryKey: ['progress'], queryFn: () => 1 });",
      'export const reset = (repository: { clearData(): void }) => repository.clearData();',
    ].map((source) => ['no-restricted-syntax', source, filePath]),
    // The FlatList property ban replaces the mobile block's crypto property bans unless it repeats them.
    [
      'no-restricted-properties',
      'export const secret = () => globalThis.crypto.getRandomValues(new Uint8Array(32));',
      filePath,
    ],
  ]),
  // #241: the global crypto object skips randomSecretHex().
  [
    'no-restricted-globals',
    'export const secret = () => crypto.getRandomValues(new Uint8Array(32));',
  ],
  [
    'no-restricted-globals',
    'const { getRandomValues } = crypto; export const secret = () => getRandomValues(new Uint8Array(32));',
  ],
  ...['globalThis', 'global', 'window', 'self'].map((object) => [
    'no-restricted-properties',
    `export const secret = () => ${object}.crypto.getRandomValues(new Uint8Array(32));`,
  ]),
  // An alias of the global object reaches the same crypto object.
  ...[
    'const host = globalThis; export const secret = () => host.crypto.getRandomValues(new Uint8Array(32));',
    "const host = global; export const secret = () => host['crypto'].getRandomValues(new Uint8Array(32));",
    'const host = self; const { crypto: web } = host; export const secret = () => web.getRandomValues(new Uint8Array(32));',
    'export const secret = () => (window as typeof globalThis).crypto.getRandomValues(new Uint8Array(32));',
    'export const secret = (host = globalThis) => host?.crypto.getRandomValues(new Uint8Array(32));',
  ].map((source) => ['no-restricted-properties', source]),
  ...[
    "useQuery({ queryKey: ['progress'] as const });",
    "useQuery({ 'queryKey': ['progress'] });",
    "useQuery({ [`queryKey`]: ['progress'] });",
    "useQuery({ queryKey: [...progressKey(owner), 'day'] });",
    ...[
      'getQueryData',
      'getQueryDefaults',
      'getQueryState',
      'setQueryData',
      'setQueryDefaults',
    ].flatMap((method) => [
      `queries.${method}(['progress']);`,
      `queries['${method}'](['progress']);`,
      `queries[\`${method}\`](['progress']);`,
      // Reading the method without a direct call hides its key.
      `queries.${method}.call(queries, ['progress']);`,
      `queries['${method}'].apply(queries, [['progress']]);`,
      `export const read = queries.${method}.bind(queries);`,
      `Reflect.apply(queries.${method}, queries, [['progress']]);`,
      `Reflect.get(queries, '${method}');`,
      `Reflect.get(queries, \`${method}\`);`,
      `const { ${method} } = queries;`,
      `const { '${method}': read } = queries;`,
    ]),
  ].map((source) => ['no-restricted-syntax', source]),
  // The route and feature block replaces the mobile syntax bans unless it repeats them.
  ...[
    production,
    'apps/mobile/src/features/progress/ProgressScreen.tsx',
    'apps/mobile/src/app/data.tsx',
  ].flatMap((filePath) =>
    [
      "import { useQuery } from '@tanstack/react-query'; export const useRead = () => useQuery({ queryKey: ['progress'], queryFn: () => 1 });",
      "import type { QueryClient } from '@tanstack/react-query'; export const seed = (queries: QueryClient) => queries.setQueryData(['progress'], 1);",
      "export const open = () => import('./native-store');",
      "import type { QueryClient } from '@tanstack/react-query'; export const read = (queries: QueryClient) => queries.getQueryData.call(queries, ['progress']);",
      "import { Stop } from 'react-native-svg'; export const Glow = () => <Stop offset=\"0\" stopColor=\"rgba(252, 225, 203, 0.3)\" />;",
      "import { Stop } from 'react-native-svg'; export const Fade = () => <Stop offset=\"1\" stopOpacity={0} />;",
    ].map((source) => ['no-restricted-syntax', source, filePath]),
  ),
  ...[
    "import { Stop } from 'react-native-svg'; export const Glow = () => <Stop offset=\"0\" stopColor=\"#FCE1CB\" />;",
  ].map((source) => [
    'no-restricted-syntax',
    source,
    'apps/mobile/src/features/progress/day-details/DaySheet.tsx',
  ]),
  ...[
    'clearData',
    'erase',
    'restoreJournal',
    'mergeCompletions',
    'mergeSyncedJournal',
    'observeDataEpoch',
    'withDataMigration',
  ].flatMap((operation) =>
    [
      `export const run = (repository: Repository) => repository.${operation}();`,
      `export const run = (repository: Repository) => repository['${operation}']();`,
      `export const run = (repository: Repository) => repository[\`${operation}\`]();`,
      `export const run = (repository: Repository) => { const { ${operation} } = repository; return ${operation}; };`,
      `export const run = (repository: Repository) => { const { ['${operation}']: run } = repository; return run; };`,
      `export const run = (repository: Repository) => Reflect.get(repository, '${operation}');`,
    ].flatMap((source) =>
      [
        'apps/mobile/src/features/settings/data/SettingsDataScreen.tsx',
        'apps/mobile/src/app/data.tsx',
      ].map((filePath) => ['no-restricted-syntax', source, filePath]),
    ),
  ),
  // scripts/quality/routes.test.mjs finds the installation providers by their literal JSX tag.
  ...[
    "import { AppProvider as Root } from '../app-support/providers/AppProvider'; export const Layout = () => <Root />;",
    "import * as Motion from '../platform/motion/MotionPreferencesProvider'; export const Layout = () => <Motion.MotionPreferencesProvider />;",
    "export { HapticsPreferencesProvider as Haptics } from '../platform/haptics/HapticsPreferencesProvider';",
    "import { HapticsPreferencesProvider } from '../platform/haptics/HapticsPreferencesProvider'; export default HapticsPreferencesProvider;",
    "import * as Appearance from '../platform/appearance/AppearancePreferencesProvider'; export const Layout = () => <Appearance.AppearancePreferencesProvider />;",
    "import { AppearancePreferencesProvider as Theme } from '../platform/appearance/AppearancePreferencesProvider'; export const Layout = () => <Theme />;",
    "import { AppProvider } from '../app-support/providers/AppProvider'; const Root = AppProvider; export const Layout = () => <Root />;",
    "import * as Providers from '../app-support/providers/AppProvider'; const { AppProvider: Root } = Providers; export const Layout = () => <Root />;",
    "import * as Providers from '../app-support/providers/AppProvider'; export const Root = Providers.AppProvider;",
  ].map((source) => [
    'no-restricted-syntax',
    source,
    'apps/mobile/src/app/_layout.tsx',
  ]),
  [
    'no-restricted-syntax',
    "import { execFileSync } from 'node:child_process'; execFileSync('git', ['diff', '--name-only', 'origin/main']);",
    'scripts/quality/changes.mjs',
  ],
  [
    'no-restricted-syntax',
    "import { execSync } from 'node:child_process'; execSync(`git diff --name-only ${process.env.BASE}`);",
    'scripts/quality/changes.mjs',
  ],
  [
    'no-restricted-syntax',
    "import { execFileSync } from 'node:child_process'; execFileSync('git', ['patch-id'], { input: '' });",
    'scripts/quality/changes.mjs',
  ],
  [
    'no-restricted-syntax',
    "import { execSync } from 'node:child_process'; execSync('git patch-id --stable', { input: '' });",
    'scripts/quality/changes.mjs',
  ],
  [
    'no-restricted-globals',
    'export const erase = (request: typeof fetch = fetch) => request;',
    'apps/api/src/identity/managed-deletion.ts',
  ],
  [
    'no-restricted-globals',
    "export const send = () => globalThis.fetch('https://example.invalid');",
    'apps/api/src/http/server-error-reporter.ts',
  ],
  [
    'no-restricted-globals',
    'export const send = (url: string) => fetch(url);',
    'apps/api/src/http/outbound.mts',
  ],
  [
    'no-restricted-globals',
    'export const send = (url: string) => fetch(url);',
    'apps/api/src/http/outbound.cts',
  ],
  [
    'no-restricted-globals',
    'const global = globalThis; export const send = (url: string) => global.fetch(url);',
    'apps/api/src/http/server-error-reporter.ts',
  ],
  [
    'no-restricted-globals',
    'const { fetch: send } = globalThis; export { send };',
    'apps/api/src/http/server-error-reporter.ts',
  ],
  [
    'no-restricted-globals',
    "export const send = Reflect.get(globalThis, 'fetch');",
    'apps/api/src/http/server-error-reporter.ts',
  ],
  [
    'no-restricted-globals',
    "export const send = () => self.fetch('https://example.invalid');",
    'apps/api/src/http/server-error-reporter.ts',
  ],
  [
    'no-restricted-globals',
    "export const send = () => window.fetch('https://example.invalid');",
    'apps/api/src/http/server-error-reporter.ts',
  ],
  [
    'no-restricted-imports',
    "import { fetch } from 'undici'; export const send = fetch;",
    'apps/api/src/http/server-error-reporter.ts',
  ],
  [
    'no-restricted-imports',
    "import { request } from 'undici'; export const send = request;",
    'apps/api/src/http/server-error-reporter.ts',
  ],
  // #239: Node's global, undici subpaths and Node's HTTP modules skip outboundFetch.
  [
    'no-restricted-globals',
    "export const send = () => global.fetch('https://example.invalid');",
    'apps/api/src/http/server-error-reporter.ts',
  ],
  ...[
    "import { fetch } from 'undici/lib/web/fetch/index.js'; export const send = fetch;",
    "import { request } from 'node:http'; export const send = request;",
    "import { request } from 'node:https'; export const send = request;",
    "import { get } from 'http'; export const send = get;",
    "import { request } from 'https'; export const send = request;",
  ].flatMap((source) =>
    [
      'apps/api/src/http/server-error-reporter.ts',
      'apps/api/src/identity/managed-deletion.ts',
    ].map((filePath) => ['no-restricted-imports', source, filePath]),
  ),
  [
    'no-restricted-imports',
    "import crossFetch from 'cross-fetch'; export const send = crossFetch;",
    'apps/api/src/http/server-error-reporter.ts',
  ],
  [
    'no-restricted-imports',
    "import { createClient } from '@supabase/supabase-js'; export const admin = createClient('https://example.invalid', 'secret');",
    'apps/api/src/http/server-error-reporter.ts',
  ],
  [
    'no-restricted-imports',
    "import { fetch } from 'undici'; export const send = fetch;",
    'apps/api/src/identity/managed-deletion.ts',
  ],
  // #219: .mts and .cts files skip the import boundaries and the typed rules.
  [
    'justgo/import-boundaries',
    "import { x } from '../../../mobile/src/lib/x.js'; export const y = x;",
    'apps/api/src/http/boundary.mts',
  ],
  [
    'justgo/import-boundaries',
    "import { x } from '../../../mobile/src/lib/x.js'; export const y = x;",
    'apps/api/src/http/boundary.cts',
  ],
  [
    'justgo/import-boundaries',
    "import { localJournalBackend } from '../../data/journal/storage'; export const backend = localJournalBackend;",
    'apps/mobile/src/features/progress/ProgressScreen.tsx',
  ],
  [
    'justgo/import-boundaries',
    "import { useRuntime } from './AppProvider'; export const read = useRuntime;",
    'apps/mobile/src/app-support/providers/activity-runtime.ts',
  ],
  [
    '@typescript-eslint/no-floating-promises',
    'export async function f() { Promise.resolve(1); }',
    'apps/api/src/http/boundary.mts',
  ],
  [
    '@typescript-eslint/no-floating-promises',
    'export async function f() { Promise.resolve(1); }',
    'apps/api/src/http/boundary.cts',
  ],
  [
    'justgo/rls-context',
    "export const leak = (client: { query(text: string): unknown }) => client.query('SET app.user_id = 1');",
    'apps/api/src/data-sync/journal.mts',
  ],
  ...[
    "import { sql } from 'drizzle-orm'; export const leak = (tx: { execute(query: unknown): unknown }, id: string) => tx.execute(sql`select set_config('app.user_id', ${id}, false)`);",
    "export const leak = (client: { query(text: string): unknown }) => client.query('SET app.user_id = 1');",
    "export const leak = (id: string) => `-- owner context\\nSET app.user_id = '${id}'`;",
    "export const leak = (id: string) => `/* owner */ SET app.user_id = '${id}'`;",
    'export const leak = (id: string) => `SET"app.user_id" TO \'${id}\'`;',
    "export const leak = (id: string) => `select 1; SET SESSION app.user_id = '${id}'`;",
    "import { Pool } from 'pg'; export const leak = (id: string) => new Pool({ options: `-c app.user_id=${id}` });",
    "export const leak = (id: string) => 'select set_' + `config('app.user_id', '${id}', false)`;",
  ].map((source) => [
    'justgo/rls-context',
    source,
    'apps/api/src/data-sync/journal.ts',
  ]),
  ...[
    "import { sql } from 'drizzle-orm'; export const read = (identity: any, token: string) => identity.withSession(token, async () => identity.db.execute(sql`select 1`));",
    "export const read = (identity: any, token: string) => identity.withSession(token, async (_tx: unknown, session: any) => { await identity.rateLimit(session.userId, 'write'); });",
    'export const read = (identity: any, token: string) => identity.withAccountDeletion(token, async () => identity.withSession(token, async () => 1));',
    "import { sql } from 'drizzle-orm'; export const read = (identity: any, database: any, token: string) => identity.withSession(token, async () => database.pool.query('select 1'));",
    "import { sql } from 'drizzle-orm'; export const read = (db: any) => db.transaction(async () => db.execute(sql`select 1`));",
  ].map((source) => [
    'no-restricted-syntax',
    source,
    'apps/api/src/data-sync/journal.ts',
  ]),
  ...[
    'export const owner = (claims: { email?: string }) => claims.email;',
    "export const owner = (claims: Record<string, unknown>) => claims['email'];",
    "import { sql } from 'drizzle-orm'; export const find = (address: string) => sql`select id from justgo.users where email = ${address}`;",
    'export class Owner { #eMail = ""; read() { return this.#eMail; } }',
    'export const looksLikeAddress = (claim: string) => /email/.test(claim);',
    'export const owner = (claims: { e_mail?: string }) => claims.e_mail;',
  ].map((source) => [
    'no-restricted-syntax',
    source,
    'apps/api/src/identity/managed-service.ts',
  ]),
  [
    'no-restricted-syntax',
    'export const owner = (claims) => claims.email;',
    'apps/api/src/identity/managed-service.js',
  ],
];

// The typed rules' project service lints only files on disk, and no source
// file uses .mts or .cts yet. Empty placeholders let lintText supply the code.
// A placeholder that already exists stops the run, and the ones made before it
// are removed here, because after() never runs when this file throws on load.
const placeholders = [];
const removePlaceholders = () => {
  for (const file of placeholders.splice(0)) rmSync(file, { force: true });
};
after(removePlaceholders);
try {
  for (const filePath of new Set(cases.map(([, , filePath]) => filePath))) {
    if (!/\.[mc]ts$/.test(filePath ?? '')) continue;
    const file = path.join(root, filePath);
    writeFileSync(file, '', { flag: 'wx' });
    placeholders.push(file);
  }
} catch (error) {
  removePlaceholders();
  throw error;
}

for (const [rule, source, filePath = production, severity = 2] of cases) {
  test(`lint safeguard: ${rule}`, async () => {
    const [result] = await eslint.lintText(source, {
      filePath: path.join(root, filePath),
    });
    assert.equal(result.fatalErrorCount, 0, JSON.stringify(result.messages));
    const violations = result.messages.filter(
      (message) => message.ruleId === rule,
    );
    assert.ok(violations.length > 0, JSON.stringify(result.messages));
    assert.ok(violations.every((message) => message.severity === severity));
  });
}

test('RLS context lint accepts ordinary SQL, messages and built-in connection options', async () => {
  const [result] = await eslint.lintText(
    `
    import { sql } from 'drizzle-orm';
    import { Pool } from 'pg';
    import { users } from '../db/schema/index.js';
    export const update = (id: string) =>
      sql\`update \${users} set deleted_at = now() where \${users.id} = \${id}\`;
    export const upsert = (id: string) =>
      sql\`insert into justgo.users (id) values (\${id}) on conflict (id) do update set deleted_at = null\`;
    export const hint = () => new Error('Set DATABASE_URL to the loopback justgo_test database.');
    export const pool = new Pool({ options: '-c statement_timeout=5000' });
  `,
    { filePath: path.join(root, 'apps/api/src/data-sync/journal.ts') },
  );
  assert.equal(result.fatalErrorCount, 0, JSON.stringify(result.messages));
  assert.deepEqual(
    result.messages.filter(
      (message) => message.ruleId === 'justgo/rls-context',
    ),
    [],
  );
});

test('Owner transaction lint accepts work through tx and connections opened outside the callback', async () => {
  const [result] = await eslint.lintText(
    `
    import { sql } from 'drizzle-orm';
    export const read = async (identity: any, token: string, address: string) => {
      await identity.rateLimit(address, 'identity');
      const rows = await identity.withSession(token, async (tx: any, session: any) => {
        await identity.rateLimitAccount(tx, session.userId, 'write');
        return tx.execute(sql\`select id from justgo.devices\`);
      });
      return identity.db.transaction(async (tx: any) => ({ rows, guest: await tx.execute(sql\`select 1\`) }));
    };
  `,
    { filePath: path.join(root, 'apps/api/src/data-sync/journal.ts') },
  );
  assert.equal(result.fatalErrorCount, 0, JSON.stringify(result.messages));
  assert.deepEqual(
    result.messages.filter(
      (message) => message.ruleId === 'no-restricted-syntax',
    ),
    [],
  );
});

test('Mobile syntax bans accept scoped query keys, type-only imports and coordinated data calls', async () => {
  const [result] = await eslint.lintText(
    `
    import { useQuery, type QueryClient } from '@tanstack/react-query';
    import { accountKey } from '../../lib/network/account-client';
    import type { ActivityRuntime } from '../../app-support/providers/activity-runtime';
    import type { AccountRepository } from '../../data/activity/repository';
    import { Stop } from 'react-native-svg';
    import { stopPaint } from '../../theme/stop-paint';
    export type Native = typeof import('react-native');
    export type Clear = Pick<AccountRepository, 'clearData'>;
    export const useRead = (owner: string, queries: QueryClient) => {
      const queryKey = accountKey(owner, 'progress');
      void queries.invalidateQueries({ queryKey });
      queries.setQueryData(accountKey(owner, 'progress', 'day'), 1);
      queries.setQueryData([...accountKey(owner, 'progress'), 'week'], 1);
      useQuery({ queryKey: [...accountKey(owner, 'progress'), 'month'], queryFn: () => 1 });
      queries.getQueryState?.(accountKey(owner, 'progress', 'year'));
      queries['setQueryDefaults'](accountKey(owner, 'access'), {});
      return useQuery({ queryKey: accountKey(owner, 'access'), queryFn: () => queries.getQueryData(queryKey) });
    };
    export const Glow = ({ color }: { color: string }) => <Stop offset="0" {...stopPaint(color, 0.5)} />;
    export type ReadKey = QueryClient['getQueryData'];
    export const wipe = (activity: ActivityRuntime) => activity.deleteAllData();
  `,
    {
      filePath: path.join(
        root,
        'apps/mobile/src/features/progress/ProgressScreen.tsx',
      ),
    },
  );
  assert.equal(result.fatalErrorCount, 0, JSON.stringify(result.messages));
  assert.deepEqual(
    result.messages.filter(
      (message) => message.ruleId === 'no-restricted-syntax',
    ),
    [],
  );
});

test('Mobile syntax bans exempt tests, which load modules lazily and seed data directly', async () => {
  const [result] = await eslint.lintText(
    `
    export const load = () => import('./SettingsDataScreen');
    export const seed = (queries: QueryClient) => queries.setQueryData(['progress'], 1);
    export const wipe = (repository: Repository) => repository.clearData();
  `,
    {
      filePath: path.join(
        root,
        'apps/mobile/src/features/settings/data/SettingsDataScreen.test.tsx',
      ),
    },
  );
  assert.equal(result.fatalErrorCount, 0, JSON.stringify(result.messages));
  assert.deepEqual(
    result.messages.filter(
      (message) => message.ruleId === 'no-restricted-syntax',
    ),
    [],
  );
});

test('Mobile syntax bans accept installation providers imported and rendered by their own names', async () => {
  const [result] = await eslint.lintText(
    `
    import { AppProvider, useIdentity } from '../app-support/providers/AppProvider';
    import { MotionPreferencesProvider } from '../platform/motion/MotionPreferencesProvider';
    import { HapticsPreferencesProvider } from '../platform/haptics/HapticsPreferencesProvider';
    import { AppearancePreferencesProvider } from '../platform/appearance/AppearancePreferencesProvider';
    export { AppProvider };
    const Shell = () => { useIdentity(); return null; };
    export const Layout = () => (
      <MotionPreferencesProvider>
        <HapticsPreferencesProvider>
          <AppearancePreferencesProvider>
            <AppProvider>
              <Shell />
            </AppProvider>
          </AppearancePreferencesProvider>
        </HapticsPreferencesProvider>
      </MotionPreferencesProvider>
    );
  `,
    { filePath: path.join(root, 'apps/mobile/src/app/_layout.tsx') },
  );
  assert.equal(result.fatalErrorCount, 0, JSON.stringify(result.messages));
  assert.deepEqual(
    result.messages.filter(
      (message) => message.ruleId === 'no-restricted-syntax',
    ),
    [],
  );
});

test('Testing Library accepts awaited native queries and synchronous renderer inspection', async () => {
  const [result] = await eslint.lintText(
    `
    import { render, waitFor } from '@testing-library/react-native';
    async function check() {
      const screen = render(<Text />);
      await screen.findByText('Ready');
      await waitFor(() => screen.getByText('Ready'));
      screen.getByText('Ready').findByType(Text);
    }
  `,
    { filePath: path.join(root, tests) },
  );
  assert.equal(result.fatalErrorCount, 0, JSON.stringify(result.messages));
  assert.deepEqual(
    result.messages.filter((message) =>
      message.ruleId?.startsWith('testing-library/'),
    ),
    [],
  );
});
