import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  brief,
  exclusion,
  format,
  maxBatchPulls,
  maxListedFiles,
  needsVerdict,
  plan,
  sizedFilesOf,
} from './verify-batch.mjs';

const head = 'a'.repeat(40);
const verdict = (kind, sha = head) => ({
  authorAssociation: 'OWNER',
  body: `Verifier verdict: ${kind} on base \`${'b'.repeat(7)}\`, head \`${sha.slice(0, 7)}\`\nSensitive: no`,
  url: 'https://example.test/c',
  createdAt: '2026-11-10T00:00:00Z',
});
const pull = (number, files, extra = {}) => ({
  number,
  title: `PR ${number}`,
  isDraft: false,
  headRefOid: head,
  comments: [],
  statusCheckRollup: [],
  files: files.map(([path, additions, deletions = 0]) => ({
    path,
    additions,
    deletions,
  })),
  ...extra,
});

test('a PR needs a verdict until a PASS covers its head', () => {
  assert.equal(needsVerdict(pull(1, [['a.ts', 1]])), true);
  assert.equal(
    needsVerdict(pull(1, [['a.ts', 1]], { comments: [verdict('PASS')] })),
    false,
  );
  assert.equal(
    needsVerdict(
      pull(1, [['a.ts', 1]], { comments: [verdict('PASS', 'c'.repeat(40))] }),
    ),
    true,
  );
  assert.equal(
    needsVerdict(pull(1, [['a.ts', 1]], { comments: [verdict('FAIL')] })),
    true,
  );
  for (const kind of ['PASS', 'PASS+NOTES']) {
    const shown = verdict(kind);
    shown.body += '\nFailure shown: `jest` on the head shows a crash';
    assert.equal(
      needsVerdict(pull(1, [['a.ts', 1]], { comments: [shown] })),
      true,
      kind,
    );
  }
  // A passed check covers a carried verdict after a merge from main.
  assert.equal(
    needsVerdict(
      pull(1, [['a.ts', 1]], {
        comments: [verdict('PASS', 'c'.repeat(40))],
        statusCheckRollup: [{ name: 'verdict', conclusion: 'SUCCESS' }],
      }),
    ),
    false,
  );
  // While the check runs after a merge from main, the PR waits for it.
  const older = { comments: [verdict('PASS', 'c'.repeat(40))] };
  assert.equal(
    needsVerdict(
      pull(1, [['a.ts', 1]], {
        ...older,
        statusCheckRollup: [{ name: 'verdict', status: 'IN_PROGRESS' }],
      }),
    ),
    false,
  );
  assert.equal(
    needsVerdict(
      pull(1, [['a.ts', 1]], {
        ...older,
        statusCheckRollup: [
          { name: 'verdict', status: 'COMPLETED', conclusion: 'FAILURE' },
        ],
      }),
    ),
    true,
  );
  assert.equal(needsVerdict(pull(1, [['a.ts', 1]], older)), true);
});

test('drafts, sensitive paths, boundary files and large PRs keep their own verifier', () => {
  assert.equal(exclusion(pull(1, [['a.ts', 1]], { isDraft: true })), 'draft');
  assert.match(
    exclusion(pull(1, [['apps/api/src/identity/x.ts', 1]])),
    /^sensitive path/,
  );
  for (const path of [
    'packages/contracts/src/a.ts',
    'apps/api/src/db/schema-extra.ts',
    '.github/workflows/ci.yml',
    'apps/mobile/package.json',
    'package-lock.json',
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    '.npmrc',
    '.claude/hooks/x.mjs',
    '.claude/settings.json',
    '.claude/skills/verify-justgo/SKILL.md',
    'eslint.config.mjs',
    'scripts/quality/verdict-patch.mjs',
  ])
    assert.match(exclusion(pull(1, [[path, 1]])), /^boundary file/, path);
  assert.equal(
    exclusion(pull(1, [['scripts/quality/verdict-patch.test.mjs', 1]])),
    undefined,
  );
  assert.match(
    exclusion(pull(1, [['a.ts', 100, 51]])),
    /151 counted changed lines/,
  );
});

test('privacy code, private writing and the legal pages are sensitive', () => {
  for (const path of [
    'apps/api/src/build-app.ts',
    'apps/api/src/http/outbound-fetch.ts',
    'apps/api/src/http/server-error-reporter.ts',
    'apps/api/src/db/owner-transaction.ts',
    'apps/api/src/db/schema/index.ts',
    'apps/api/src/db/schema/billing.ts',
    'apps/mobile/src/app-support/providers/AppProvider.tsx',
    'apps/mobile/src/app-support/diagnostics/event.ts',
    'apps/mobile/src/data/activity/model.ts',
    'apps/mobile/src/data/journal/storage.ts',
    'apps/mobile/src/features/settings/data/SettingsDataScreen.tsx',
    'apps/mobile/src/features/settings/export/data-export.ts',
    'apps/mobile/src/lib/network/account-client.ts',
    'apps/mobile/src/platform/auth/auth-storage.ts',
    'apps/mobile/src/platform/icloud/index.ts',
    'apps/mobile/plugins/with-sentry-privacy.cjs',
    'docs/legal/PRIVACY_POLICY_DRAFT.md',
    'apps/mobile/src/features/reflections/controller.ts',
    'apps/mobile/src/app-support/acceptance/AcceptanceScreen.tsx',
    'apps/api/src/http/legal-drafts.ts',
    'sites/legal/build.mjs',
  ])
    assert.match(exclusion(pull(1, [[path, 1]])), /^sensitive path/, path);
  // Neighbours outside the privacy areas stay small.
  for (const path of [
    'apps/mobile/src/app-support/saving/SavingNotice.tsx',
    'apps/mobile/src/lib/network/http.ts',
    'apps/mobile/src/platform/haptics/index.ts',
    'apps/api/src/http/parse.ts',
  ])
    assert.equal(exclusion(pull(1, [[path, 1]])), undefined, path);
});

test('tests and docs do not count toward the size, but agent instructions do', () => {
  assert.equal(
    exclusion(
      pull(1, [
        ['a.ts', 150],
        ['apps/mobile/src/a.test.tsx', 900],
        ['apps/api/tests/b.ts', 900],
      ]),
    ),
    undefined,
  );
  assert.equal(
    exclusion(
      pull(1, [
        ['a.ts', 150],
        ['docs/implementation-plan/README.md', 400],
        ['apps/mobile/README.md', 400],
      ]),
    ),
    undefined,
  );
  for (const path of ['AGENTS.md', 'docs/operations/X.md'])
    assert.match(
      exclusion(pull(1, [[path, 151]])),
      /151 counted changed lines/,
      path,
    );
});

test('batches close at the PR limit, in number order', () => {
  const pulls = [
    pull(9, [['a.ts', 140]]),
    pull(3, [['b.ts', 140]]),
    pull(5, [['c.ts', 140]]),
    pull(7, [['apps/api/drizzle/0001.sql', 1]]),
    pull(8, [['d.ts', 1]], { comments: [verdict('PASS')] }),
  ];
  const result = plan(pulls);
  assert.deepEqual(
    result.batches.map((batch) => batch.pulls.map((p) => p.number)),
    [[3, 5, 9]],
  );
  assert.equal(result.batches[0].lines, 420);
  assert.deepEqual(
    result.alone.map((p) => p.number),
    [7],
  );
  const small = Array.from({ length: maxBatchPulls + 1 }, (_, i) =>
    pull(i + 1, [['e.ts', 1]]),
  );
  assert.deepEqual(
    plan(small).batches.map((batch) => batch.pulls.length),
    [maxBatchPulls, 1],
  );
});

test('the report names every batch and every PR left alone', () => {
  const text = format(
    plan([pull(3, [['b.ts', 2]]), pull(4, [['.github/x.yml', 1]])]),
  );
  assert.match(text, /Batch 1 \(2 lines, only one fits\):\n {2}#3 PR 3/);
  assert.match(
    text,
    /Own verifier:\n {2}#4 PR 4: boundary file \.github\/x\.yml/,
  );
  assert.match(text, /--brief <n>\.\.\.$/);
  assert.equal(format(plan([])), 'No open PR needs a verdict.');
});

test('the brief names the PRs and carries the verifier rules', () => {
  const one = brief([12]);
  assert.match(one, /^Agent description: Verify PR #12\n/);
  assert.match(
    one,
    /JustGO PR #12 \(https:\/\/github\.com\/anthonyyoo24\/justgo\/pull\/12\)\. You did not write it\./,
  );
  const two = brief([7, 8]);
  assert.match(two, /^Agent description: Verify PRs #7, #8\n/);
  assert.match(two, /each PR/);
  for (const text of [one, two]) {
    assert.match(text, /gh pr checks <n>/);
    assert.match(text, /Do not rerun install/);
    assert.match(text, /no fuzzer/);
    assert.match(text, /evidence\.mjs reuse --pr <n>/);
    assert.match(text, /evidence\.mjs save --pr <n> --by verifier/);
    assert.match(text, /never real programs such as `say`/);
    assert.match(text, /File no issues/);
    assert.match(
      text,
      /^Verifier verdict: <PASS\|PASS\+NOTES\|FAIL> on base `<base-sha>`, head `<head-sha>`$/m,
    );
    assert.match(text, /^Sensitive: <yes\|no>$/m);
    assert.match(text, /Failure shown:/);
    assert.match(text, /a bug you reproduced/);
    assert.match(text, /difference from the design board/);
    assert.match(text, /side by side in each theme/);
    assert.match(text, /^- A defect that `main` already had .*`Follow-up: /m);
    assert.doesNotMatch(text, /Anything else is a note/);
  }
});

test('--brief prints the brief and refuses a missing or bad number', () => {
  const script = fileURLToPath(new URL('./verify-batch.mjs', import.meta.url));
  const run = (...args) =>
    spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  const ok = run('--brief', '7', '8');
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(ok.stdout.trimEnd(), brief([7, 8]));
  assert.notEqual(run('--brief').status, 0);
  assert.notEqual(run('--brief', 'x').status, 0);
});

// A one-line patch that swaps the string `before` for `after`.
const swap = (before, after) =>
  [
    '@@ -81,3 +81,3 @@',
    ' const identityExistsMessage = (provider: SignInProvider) =>',
    `-  \`That \${providerAccountNames[provider]} ${before}\`;`,
    `+  \`That \${providerAccountNames[provider]} ${after}\`;`,
    ' const isIdentityExists = (error: unknown) =>',
  ].join('\n');
const controller =
  'apps/mobile/src/app-support/identity/auth/managed-controller.ts';
const withPatch = (number, patch, extra = []) => ({
  ...pull(number, [[controller, 1, 1], ...extra]),
  files: [
    { path: controller, additions: 1, deletions: 1, patch },
    ...extra.map(([path, additions, deletions = 0]) => ({
      path,
      additions,
      deletions,
    })),
  ],
});

test('a sensitive file whose patch only rewords user-facing text is small (#510)', () => {
  const copy = swap(
    'already has its own JustGO account. You’re still signed in.',
    'already has its own JustGO account.',
  );
  assert.equal(exclusion(withPatch(1, copy)), undefined);
  assert.deepEqual(
    plan([withPatch(1, copy)]).batches.map((batch) =>
      batch.pulls.map((p) => p.number),
    ),
    [[1]],
  );
  // The other rules still apply.
  assert.match(
    exclusion(withPatch(1, copy, [['.github/x.yml', 1]])),
    /^boundary file/,
  );
  assert.match(
    exclusion(withPatch(1, copy, [['apps/api/src/identity/x.ts', 1]])),
    /^sensitive path apps\/api/,
  );
  assert.match(
    exclusion(withPatch(1, copy, [['a.ts', 150]])),
    /152 counted changed lines/,
  );
});

test('a changed URL, identifier or code token, or a missing patch, keeps a sensitive file sensitive', () => {
  for (const patch of [
    swap('opens https://justgo.app/a.', 'opens https://evil.test/a.'),
    swap('has code IDENTITY_EXISTS.', 'has code IDENTITY_TAKEN.'),
    [
      '@@ -81,3 +81,3 @@',
      '-  `That ${providerAccountNames[provider]} is taken.`;',
      '+  `That ${provider} is taken.`;',
    ].join('\n'),
    undefined,
    '',
  ])
    assert.match(
      exclusion(withPatch(1, patch)),
      /^sensitive path apps\/mobile/,
      String(patch),
    );
});

test('GitHub files keep their patch, except a rename, which keeps neither', () => {
  const patch = swap('is taken.', 'is in use.');
  assert.deepEqual(
    sizedFilesOf([
      { filename: controller, additions: 1, deletions: 1, patch },
      {
        filename: 'apps/mobile/src/features/a.tsx',
        previous_filename: controller,
        additions: 1,
        deletions: 1,
        patch,
      },
    ]),
    [
      { path: controller, additions: 1, deletions: 1, patch },
      { path: 'apps/mobile/src/features/a.tsx', additions: 1, deletions: 1 },
      { path: controller, additions: 0, deletions: 0 },
    ],
  );
  assert.equal(sizedFilesOf([]), undefined);
  assert.equal(
    sizedFilesOf(
      Array.from({ length: maxListedFiles }, () => ({ filename: 'a' })),
    ),
    undefined,
  );
});
