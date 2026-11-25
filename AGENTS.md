# Working on JustGO

The agent process is pstack (in Claude Code, `/pstack:poteto-mode`). Where pstack
and this file disagree, follow pstack. The Git and autonomy rules below still hold.
This file holds what pstack cannot know about JustGO: the repository map, where
each fact lives, the rules and what enforces them, and the owner's permissions.

## Repository map and common commands

- `apps/mobile` (`@justgo/mobile`): Expo app. `apps/api` (`@justgo/api`): API
  and database. `packages/contracts` (`@justgo/contracts`): shared Zod contracts.
  `e2e/`: saved Playwright journeys. `scripts/quality` and `scripts/journeys`:
  architecture, coverage and journey tooling. `.claude/skills/verify-justgo`: the
  skill that starts, drives and checks the running app.
- Use the pinned Node and pnpm versions from the root manifests and `.nvmrc`.
  Corepack provides pnpm (`corepack enable pnpm` once per machine). Install a
  checkout or worktree with `pnpm install --frozen-lockfile`. Every worktree
  then links its `node_modules` from the one shared pnpm store, so a new
  worktree adds almost no disk.
- pnpm passes the words after a script name straight to the script, so leave
  out the `--` that npm needed. `pnpm run build:legal --production` is right.
  `pnpm run build:legal -- --production` hands the script a literal `--`.
- Before you change Expo, React Native or native code, read the docs for the
  `expo` version in `apps/mobile/package.json` at
  `docs.expo.dev/versions/v<major>.0.0/`. Your training data may describe an older
  SDK. A native module or configuration change needs a new binary, and a
  JavaScript export does not prove native modules, Keychain behavior or device
  acceptance.
- To run one test file, pass `--runTestsByPath src/<path>.test.tsx` to the
  mobile `test` script, or `<path>` to the API and contracts scripts.

| Command                                       | Purpose                                                                                                                                                             |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter <workspace> run test`          | Workspace unit, component and contract tests. The API default skips database cases.                                                                                 |
| `pnpm --filter <workspace> run typecheck`     | Focused TypeScript. Mobile regenerates its Expo route types first.                                                                                                  |
| `pnpm run lint`                               | Repository lint and dependency-direction rules                                                                                                                      |
| `pnpm run test:architecture`                  | Tooling, boundary, fixture, legal-reader and quality regressions                                                                                                    |
| `pnpm run check`                              | Online Expo Doctor, contracts build, all typechecks, lint, format, architecture and workspace tests                                                                 |
| `pnpm run db:local`                           | Prepare the isolated loopback PostgreSQL roles and database                                                                                                         |
| `pnpm run db:migrate`                         | Apply registered migrations through the migrator connection                                                                                                         |
| `pnpm run test:db`                            | Real database services and policies, plus the migration rehearsal                                                                                                   |
| `pnpm --filter @justgo/api run test:db:file`  | One database test file: `tests/<area>/<file>.integration.test.ts`, optional `-t '<name>'`. First run `db:local` (keeps an existing `.env`), then `db:migrate`.      |
| `pnpm run test:journey`                       | Saved Playwright journeys against the real app, the fixture API and the disposable database                                                                         |
| `pnpm run test:coverage`                      | Optional report with no threshold. It includes the database suites, so prepare the local database first. Output goes to ignored `coverage/{mobile,api,contracts}/`. |
| `pnpm --filter @justgo/mobile run export:web` | Cold web export. `export:ios` is the iOS one.                                                                                                                       |
| `pnpm run test:exported-web`                  | Smoke the existing web export with no API or database traffic                                                                                                       |
| `pnpm run build:legal`                        | Build the local legal pages, then check their reading and navigation in the built-in browser pane. `--production` refuses unapproved source or date metadata.       |

### Choosing checks

Classify the behavior and boundary that changed, not the directory.
`node scripts/quality/pick-checks.mjs` reads the branch's changed files
(committed since `origin/main`, plus uncommitted and untracked) and prints
the commands this table asks for, such as Jest `--findRelatedTests` and
`vitest related` for the changed files. It runs nothing. Treat its list as the
least to run, and add what the behavior needs.

| Change                                       | Checks                                                                                                                                                                                                               |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Documentation only                           | Changed-file formatting and `node --test scripts/quality/doc-links.test.mjs`. No app tests, builds or UI checks.                                                                                                     |
| Contained code change                        | Focused tests for the changed behavior and its consumers, affected workspace typechecks, `pnpm run lint` and changed-file formatting. Affected saved journeys, and a `verify-justgo` drive for a user-facing change. |
| Contracts, tsconfig, ESLint or `e2e/support` | Also `pnpm run build:contracts && pnpm run typecheck` from the root, which covers every workspace and the journeys.                                                                                                  |
| API, shared protocol or data                 | Also `pnpm run test:db` against loopback `justgo_test`, with ownership, replay, failure and migration cases. A mobile UI or navigation change alone does not cross this boundary.                                    |
| Dependencies, Expo or native                 | Full `pnpm run check` with its online Expo Doctor, plus the native build and device acceptance the change affects.                                                                                                   |
| Release build                                | Full `pnpm run check`, the saved journeys and exports, `test:db`, and the open hosted, staging and physical-device gates.                                                                                            |

Before pushing, run the checks for the touched paths on the committed head. CI
runs the full set on every pull request that changes more than Markdown and
agent tooling. A PR made only of Markdown, `.claude/hooks/`,
`.claude/settings.json` and `scripts/quality/` files (except the ones that app
jobs run, listed in `ci-changes.mjs`) runs only `static`. Live Expo Doctor and
the API dependency audit run in the `dependencies` job only when a PR changes a
manifest, the lockfile, pnpm or Node settings, mobile root config, plugins or
native code, or the CI pieces that run them. The daily `dependency-health.yml`
runs both on `main` and keeps one issue open while either fails. A local
pass does not prove a hosted pass, so read each stacked branch's own CI run. Expand
the local checks for a concrete failure or an explicit owner request, and state
the trigger.

Reuse existing tools and caches. Do not rerun a passed check that a broader
command already ran unless its inputs changed or a failure needs investigation.
Native signing or build upgrades need a separate task.

Its shell is zsh, and some searches there fail silently. Quote glob arguments such
as `--include='*.ts'`, or an unquoted one aborts the command. `git grep -E '\bword\b'`
matches nothing on macOS, so use `git grep -w` or `-P` for word boundaries. Treat an
empty search as unproven until a second method agrees.

## Proving a change works

pstack's `prove-it-works` principle and `tdd` skill set the method. JustGO adds
these rules:

- Drive a user-facing change through `verify-justgo`. Read an API or data change
  back from the database or the response.
- Give each claim one verdict and name its surface. **Verified** means the check
  ran on the real surface and showed the claimed behavior. **Not verified** means
  it ran and showed something else. **Inconclusive** means it could not run or
  could not tell, for example because the surface needs a physical phone. Say what
  blocked it. The `verify-justgo` Gotchas list what browser evidence cannot prove.
- If two runs of the same check disagree, the claim is Inconclusive until you can
  explain the difference. Do not keep the passing run. When a change makes the
  code under test match `main`, a pass proves nothing unless the run shows which
  code it served, or it first failed at the same level.
- A verifier saves each screen it drives with
  `node scripts/quality/evidence.mjs save --by verifier`, which records the head
  in the main checkout's ignored `.local/evidence/`. A fresh verifier on a later
  fix round runs `evidence.mjs reuse --pr <n>` and may skip a screen only when
  every file changed since that head is a test or Markdown outside
  `docs/legal/`, as `git diff --stat <saved-head> <head>` shows. The legal pages
  are built from `docs/legal/`, so a change there, like any other change, drives
  every screen again. A builder may save with `--by builder` to show which screens it
  claims, but its screenshots are never reused, so each verdict rests on what a
  verifier saw.
- Keep the Playwright journeys, the web adapters and the fixture safeguards until a
  native drive proves the same app, API and database cases and passes hosted CI.
- When behavior depends on storage, transport, time or randomness, control it
  through the existing seam, such as the vault, `fetch`, AppState or a clock. The
  test then controls failures, timing and retries without replacing the domain
  logic. Add a small interface only where no seam exists.
- In mobile provider tests, mount the real provider, controller and client. Give
  them a controllable vault, `fetch` and AppState, and use fake timers for expiry
  and polling. Before you restore real timers, unmount, cancel and clear the
  queries, flush queued callbacks, and drain TanStack notification timers inside
  an async `act`. In an account-switch test, await the old account's refresh
  before you replace its transport fixture. Observe the new account's request
  before you resolve it, and assert distinct totals. Do not add waits to hide a
  race.

## Where facts live

- [The implementation plan](docs/implementation-plan/README.md) owns phase scope
  and sequencing. When a task names a phase, read that phase before you edit.
  Change the plan only when scope or a decision changes. Keep a task's scope
  bounded, and preserve existing behavior unless the task changes it.
- No doc owns identity, the app shell, saving, sync or deletion epochs. Their
  rules are in [Rules and what enforces them](#rules-and-what-enforces-them).
  [Account sync setup](docs/operations/ACCOUNT_SYNC_SETUP.md) owns the provider
  settings and accepted security exceptions. In
  `apps/mobile/src/app-support/identity`, `auth/` owns sign-in, provider
  switching and logout, and `deletion/` owns account deletion.
  `apps/api/src/identity` owns the server side. In
  `apps/mobile/src/data`, `activity/` owns completion history. `journal/` owns
  private writing. `cloud/` owns the cloud download, journal sync, delete-all and
  guest adoption, and the iCloud copy. Its coordinator uploads completions through
  `/v1/completion-restores` in ordinary sync, adoption and import. `backup/` owns
  the file formats. Their tests
  sit beside them.
- No doc owns clock coordination. In `apps/mobile/src`,
  `app-support/providers/activity-runtime.ts` rolls the journal day at minute
  boundaries and local midnight through the injected `JournalClock`. Its
  tests sit beside it. The app makes no access check while JustGO is free, so
  nothing on the phone applies a server clock offset.
- The workspace manifests, `.nvmrc` and the lockfile own the stack and its
  versions, and `scripts/quality/ci-workflow.test.mjs` owns the CI shape. The
  source tree is the path map, and
  [Placement and move rules](#placement-and-move-rules) say where new code goes.
- Each operations doc owns the local rehearsals for its area.
- Open gates are GitHub issues labeled `gate` (`gh issue list --label gate`). File
  a `gate` issue for each deferred device, hosted or staging check. File an issue
  for each deferral Anthony approves of a `FAIL` that shows a failure. A note in
  a `PASS+NOTES` verdict stays in that comment. Close each issue with a link to
  its evidence.
- File a bug you find outside your task as an issue with its reproduction. Label
  it `bug` and exactly one of these:
  - `agent-fix`: a failing test reproduces the bug and the fix needs no product
    decision. Commit the test with the issue number in its title or in the
    comment directly above it, or attach the test to the issue. Jest
    workspaces write it as `it.failing` or `test.failing`, and Vitest
    workspaces (`apps/api`, `packages/contracts`) as `it.fails` or `test.fails`.
  - `needs-decision`: the bug has more than one reasonable fix, and the choice
    is a product decision. Anthony picks, and the issue then becomes `agent-fix`.
  - `blocked`: the fix needs a physical phone, a provider setting or a deploy.
- A run with a decision trail records each filed bug in a row whose phase is
  `bug`, whose evidence is the issue URL and whose result is the issue's label. A
  bug the run fixes without an issue takes the result `fixed: <PR URL>`. Only a
  finding that turns out not to be a bug takes `skip: <reason>`, never one that
  only seems minor or hard to reach. A later `bug` row
  replaces an earlier one that names the same issue, or that has the same
  evidence text when it names none. The latest row for each bug needs a label, a
  fixing PR or a skip reason before the run ends.
- Agents in interactive sessions fix `agent-fix` issues. The nightly claude.ai
  cloud routine, with a builder and a separate verifier for each fix, has been
  paused since 2026-11-10, so filing an issue does not queue a fix.
  [Nightly agent-fix](docs/operations/NIGHTLY_AGENT_FIX.md) owns its status,
  setup, connectors, prompt and trial limits. During the trial it opens PRs and merges
  nothing. After the trial its PRs follow the [merge rules](#git-and-autonomy).
- [TestFlight beta](docs/operations/TESTFLIGHT_BETA.md) owns the product stage and
  user count. Check it before you call anything urgent.
- Put a lasting invariant, trap or setup step in the doc that owns it. Put a fact
  outside the repo, such as a provider setting, a legal approval or an account
  fact, in the operations or legal doc that owns it.

## Placement and move rules

- Choose the product capability or supporting job before creating files, and
  name the folder after it. Add a subfolder for a cohesive group. Avoid empty
  future folders and automatic `components/hooks/services` layers.
- In mobile `src/`, `features/<name>/` holds one product capability with its
  screens, components, hooks, domain logic, API functions and tests.
  `app-support/` holds app-wide coordination (providers, startup, access,
  identity, sessions and account recovery) with its screens. `data/` holds shared
  persistence, cached activity and synchronization. `components/`, `lib/`,
  `theme/` and `platform/` hold reusable UI, general helpers, design tokens and
  platform adapters. Routes in `app/` stay thin. Developer fixtures stay in `dev/`.
- Keep `api.ts` modules wire-only. The controller, provider or query that calls
  one keeps hydration, clocks, cursor validation, account fencing and cache
  acceptance.
- Keep tests beside their owner and native and web adapter pairs together. API
  integration tests live under `apps/api/tests/`, grouped by capability (such as
  `identity/`) or by layer (`db/`, `http/`, `scripts/`).
- A move updates imports, dynamic loaders, Jest and coverage selectors, fixture
  seams, assets, packaging and deployment allowlists, scripts and docs together.
  Use import-aware rewrites, and keep move-only work in its own commit.
- For a small move within the same resolver and packaging rules, run the affected
  tests, typechecks, and import, discovery and packaging checks. Cold-bundle a
  platform only when those cannot prove module or asset resolution. A large move,
  or one that changes adapter resolution, entrypoints, shared assets or
  packaging, needs cold web and iOS exports with the exported-web smoke between
  them. Then follow the Metro restart in the `verify-justgo` Gotchas.
- Before you open the PR, review the complete file list of each touched
  directory. Keep organization within the task's responsibility and record
  unrelated cleanup separately. Preserve unrelated retained code and existing
  test and boundary safeguards.

## Rules and what enforces them

When a checked rule breaks, its check stops the work. A lint, type or test check
fails CI, a hook denies the tool call, and branch protection blocks the merge. A written rule is a judgment call that no check catches. When
an agent repeats a mistake, run `/pstack:correct`. It fixes the mistake at the
highest level that works and updates this list.

- Workspaces and mobile folders import each other only in the allowed directions, including through re-exports, `import()` and `require()`. The lint error names the broken direction.
  - Enforced by (lint): `justgo/import-boundaries` in `eslint.config.mjs`, defined in `scripts/quality/import-boundaries.mjs`, with cases in `scripts/quality/import-boundaries.test.mjs`
- Import contracts through `@justgo/contracts`, not a subpath. The API's `@justgo/contracts/openapi` import is the one exception.
  - Enforced by (lint): `justgo/import-boundaries`
- Features import only the public data modules (the local progress functions and the backup formats) and only the `AccountRepository` and `DeckPreferences` types, not storage, sync or cloud internals. Provider modules and the modules `AppProvider` imports never import `AppProvider`. Shared subscriptions such as `activity-hooks.ts` and `ProgressRefresh` take the runtime as an argument and read no React context. Each lint error names the fix.
  - Enforced by (lint, written): `justgo/import-boundaries`, with the allowed modules in `scripts/quality/import-boundaries.mjs` and cases in `import-boundaries.test.mjs` and `lint-rules.test.mjs`. It reads only the imports each file writes itself, in the TypeScript and JavaScript files of `apps` and `packages/contracts`. It finds the modules `AppProvider` composes from the relative `from` imports in `AppProvider.tsx`. Renaming that file turns the cycle check off in lint, and only the `import-boundaries.test.mjs` cases in `pnpm run test:architecture` fail. Only review catches a feature that writes around the data owners through `lib/network/account-client`, `platform/icloud` or a storage package such as AsyncStorage, a feature that reaches a data internal through an `app-support` module that re-exports it, a cycle back to `AppProvider` through a middle module, a module `AppProvider` composes through a package path or a bare `import`, and a shared subscription that reads React context from a module other than `AppProvider`.
- No `justgo` schema, table, column or routine grants anything to `anon`, `authenticated`, `PUBLIC` or any role but its owner and `justgo_runtime`. Every `justgo` table forces RLS. The Auth-session helper is the only `SECURITY DEFINER` routine, and no view runs with definer rights. The helper stays `STABLE` and returns one boolean.
  - Enforced by (test): The private-schema sweep in `apps/api/tests/db/managed-session-check.integration.test.ts` runs in `pnpm run test:db` after every migration and the helper script. The same file pins `/ready` to the helper body, volatility, boolean result and `justgo_runtime`-only access. Gate #212 covers hosted catalogs.
- TypeScript is strict.
  - Enforced by (type): `strict` in `tsconfig.base.json` and `apps/mobile/tsconfig.json`, checked by `pnpm run typecheck`
- No update lowers an account's `data_epoch` or changes its id, so a stale device cannot re-upload data that delete-all removed.
  - Enforced by (database, test, written): The `data_epoch_never_decreases` trigger from `apps/api/drizzle/0024_data_epoch_never_decreases.sql` and the `users_id_immutable` trigger from `apps/api/drizzle/0025_users_id_immutable.sql`, which refuses any change to a user id, with their cases in `apps/api/tests/data-sync/sync.integration.test.ts`. A migration that disables or replaces a trigger, or deletes and re-inserts a user row, is caught only in review
- Await each promise or handle its failure. Use `void` only for background work whose failure is already handled.
  - Enforced by (lint): `@typescript-eslint/no-floating-promises`, `no-misused-promises` and `await-thenable`, with the promise-lint cases in `import-boundaries.test.mjs`
- API code reaches another service only through `outboundFetch()`. It keeps redirects manual, so a secret or bearer never follows a `Location`. Workers rejects `redirect: 'error'` before sending, so `manual` is the only mode that is safe on every runtime. It fails a 3xx as `UNAVAILABLE` without reading its body.
  - Enforced by (lint, test, written): `no-restricted-globals` (`fetch`, `global`, `globalThis`, `self`, `window`) and `no-restricted-imports` (`undici` and its subpaths, `node-fetch`, `cross-fetch`, `http`, `https`, `node:http`, `node:https`, and `@supabase/*` outside `managed-deletion.ts`) in `apps/api/src`, with cases in `lint-rules.test.mjs`. The 3xx, passthrough and redirect-mode cases in `apps/api/tests/http/outbound-fetch.test.ts`, redirect cases in each caller's test, and `test:edge`, whose smoke checks native `Request` compatibility and redirect rejection in the pinned Supabase Edge runtime. Dynamic `import()`, `eval`, other Node network modules such as `node:http2` and `node:net`, and other HTTP packages are caught only in review.
- Auth verification runs before the owner transaction opens. Auth deletion, diagnostics delivery and any other provider I/O run only after it returns. An `outboundFetch()` call inside any `IdentityService` transaction, or inside one nested in it, fails before anything is sent, and work deferred from inside one may send once the outermost transaction commits or rolls back.
  - Enforced by (architecture, test): `IdentityService` opens every transaction, including the guest catalog and rate limits that take no owner lock, through `ownerTransactions()` in `apps/api/src/db/owner-transaction.ts`, and `outboundFetch()` refuses to send while one is open. `apps/api/tests/db/owner-transaction.test.ts` fails when the refusal is removed, stops holding across a timer or during the wait for COMMIT, lets work deferred from a nested transaction send while the outer one is open, or still refuses deferred work after commit, and `pnpm run test:edge` runs the same cases in the pinned Supabase Edge runtime. `apps/api/tests/identity/owner-transaction-io.integration.test.ts` in `pnpm run test:db` drives the real Auth verifier, Auth deletion and server error reporter through the routes. It fails when verification or deletion moves into the transaction, or when the refusal is removed. Only review catches provider I/O that bypasses `outboundFetch()`, a callback registered before the transaction opens and resolved inside it (it keeps the outer async context, so it can send), a transaction opened outside `IdentityService.db`, and services tested only with an injected verifier, deletion or reporter, which skip `outboundFetch()`.
- Switches are exhaustive, code throws only `Error` values, and type assertions and union members are necessary.
  - Enforced by (lint): `@typescript-eslint/switch-exhaustiveness-check`, `only-throw-error`, `no-unnecessary-type-assertion` and `no-redundant-type-constituents`, with cases in `scripts/quality/lint-rules.test.mjs`
- Stored identity digests stay lowercase-hex SHA-256 of the raw secret or code. A new algorithm, encoding, case or input form locks out legacy installations and stops revoked-proof tombstones and deletion receipts from matching.
  - Enforced by (test): Known-answer tests for `digest` in `apps/api/tests/identity/identity.test.ts` and for the deletion-receipt match in `apps/mobile/src/app-support/identity/deletion/cleanup.test.ts`
- Never restore an older transfer API against the schema from migration `0003_transfer_verification`, which erased plaintext transfer verification. Transfers store only a keyed verifier, and inspection never returns it.
  - Enforced by (database, test): The `transfers_verification_hmac` CHECK in `apps/api/drizzle/0003_transfer_verification.sql` refuses anything but 64 lowercase hex characters, so it stops the six plain digits but not an unkeyed SHA-256. `apps/api/tests/identity/identity.credentials.integration.test.ts` ("stores only a keyed verifier") fails on plain digits, on their unkeyed SHA-256 and on a migrated table whose CHECK no longer refuses plain digits. `packages/contracts/src/access.test.ts` (the transfer inspection has no `verification`) and `apps/api/tests/identity/identity.protocol.integration.test.ts` (the old `/v1/identity/transfers/*` paths return 404) cover the API.
- Scripts read changed paths and patch ids only through `changedPaths()` and `patchIdOf()`, which always use `-z --no-renames` and `--verbatim`.
  - Enforced by (architecture, lint): `scripts/quality/git.mjs`, the `no-restricted-syntax` entry for `scripts/**/*.mjs` in `eslint.config.mjs`, and its case in `scripts/quality/lint-rules.test.mjs`
- API source (`apps/api/src`) sets RLS context only by calling `setTransactionContext()`, which is always transaction-local. Only identity services, the guest catalog and three billing modules import it: the verifier (`apps/api/src/billing/verify.ts`) after Apple verifies the purchase, and the webhook and repair (`webhook.ts`, `repair.ts`) after the Svix signature or Apple's answer verifies, with a static import, and none re-export, bind or pass it on. Never write `app.*` settings with `SET`, `set_config` or a `-c` connection option.
  - Enforced by (lint, test, written): `justgo/rls-context` in `scripts/quality/rls-context.mjs` and `justgo/import-boundaries`, with cases in `scripts/quality/lint-rules.test.mjs` and `import-boundaries.test.mjs`. `apps/api/tests/db/database.integration.test.ts` proves the next transaction sees no owner. API tests that call `set_config` on their own `pg` clients, SQL built at runtime or read from a file, and exported wrappers are review calls.
- An owner transaction queries only through the `tx` its callback receives, never `IdentityService.db`, a pool or another identity transaction such as `rateLimit()`. Only the verified bearer names the owner, never a request field. Managed exchange, managed session requests and existing-proof recovery take no advisory lock, and recovery creates no missing credential. Recovery re-reads its credential under the owner row lock, so a revocation that commits first wins.
  - Enforced by (lint, test, written): `no-restricted-syntax` in `apps/api/src` flags `.db`, `.pool`, `.rateLimit`, a nested `withSession` or `withAccountDeletion`, and any member of `db`, `pool` or `database` inside a `withSession`, `withAccountDeletion` or `transaction` callback, with cases in `scripts/quality/lint-rules.test.mjs`. It matches names, so it also flags a callback that names its own transaction `db`, `pool` or `database`, and the fix is a rename. `packages/contracts/src/openapi.test.ts` fails on a request path, parameter or body field in either OpenAPI document whose name contains owner, user, account, subject or sub. It also fails on such a field that names no owner, such as `userAgent` or a feedback `subject`, which then needs a rename or a test change. In `pnpm run test:db`, `apps/api/tests/identity/managed-exchange.integration.test.ts` reads `pg_locks` after every statement on its pooled transport and fails on any advisory lock, and its existing-proof recovery case fails when recovery with an unknown credential succeeds or adds a credential row. `identity.credentials.integration.test.ts` commits a revocation while recovery waits on the owner lock. Only review catches another connection reached through a helper the callback calls, a callback passed by name, a connection held under another name outside the callback (`const conn = identity.db` or `const { db: conn } = identity`) or read by bracket (`identity['db']`), an owner read from an undocumented header or query, and advisory locks on managed paths no test drives.
- Logout revokes the JustGO app session, any provider-switch proof and any guest session proof before the provider SDK signs out. A failed revocation keeps logout pending and retries it, and the provider stays signed in until then.
  - Enforced by (test): In `apps/mobile/src/app-support/identity/auth/managed-controller.test.ts`, `fences uploads immediately on offline logout, retains local ownership and retries secure signout after restart` and both `finishes a logout on %s after provider sign-out cleared the session and failed` cases (restart and retry) fail when `auth.signOut()` moves ahead of the `/auth/logout` request, and `keeps logout pending and the switch proof stored when revoking the source session fails (#279)` also fails when it moves ahead of the switch-proof revocation. `keeps logout pending until the guest session left by IDENTITY_EXISTS is revoked, then signs the provider out` fails when logout skips the guest-proof revocation or signs the provider out before it.
- API code never reads, stores or matches an email, so accounts are never found or merged by email. Only the verified Auth subject, through `managed_auth_accounts`, names an owner.
  - Enforced by (lint, test): `no-restricted-syntax` in the TypeScript and JavaScript files of `apps/api/src` flags any identifier, private field, string, regular expression or template text containing `email`, `e-mail` or `e_mail` in any case, with cases in `scripts/quality/lint-rules.test.mjs`. `packages/contracts/src/data-sync.test.ts` (`requires verified bearer linking rather than request identities or email`) rejects an email in the managed session request. Only review catches an email reached under another name, such as a provider claim read through a variable key or a name built at runtime (`'em' + 'ail'`), SQL read from a file, or a migration that adds an email column.
- With `BILLING_ENABLED` on, a Supabase anonymous user with no identity signs in as a guest account, and with it off the verifier refuses one. A guest bearer reaches only `/v1/access`, `/v1/challenges`, `POST /v1/billing/verifications`, the `/v1/auth/session` and `/v1/auth/logout` routes and `DELETE /v1/account`. Every other bearer route answers 403 `SIGN_IN_REQUIRED` before it queries, through the `guests` option of `IdentityService.withSession()`, the one place that refuses. A guest flag only ends. A subscription always has an owner and moves only away from a guest account, in verification, to the caller, and an `appAccountToken` that names any account but the caller or a guest answers 409.
  - Enforced by (database, test, written): Migration `apps/api/drizzle/0030_guest_accounts.sql` makes `app_store_subscriptions.user_id` NOT NULL and adds the `managed_auth_accounts_guest_ends` and replacement `app_store_subscriptions_owner_fixed` triggers, with cases in `apps/api/tests/db/billing-tables.integration.test.ts`. `accepts an anonymous user with no identity as a guest only when guests are on` in `apps/api/tests/identity/managed-verifier.test.ts` covers the verifier. The `guest account refusals` cases in `apps/api/tests/http/openapi.test.ts` fail when the routes that answer `SIGN_IN_REQUIRED` differ from the operations whose 403 documents it, or when a refusal queries first. `refuses every owner route to a guest with 403 and writes nothing` in `apps/api/tests/data-sync/sync.integration.test.ts` and the move and token cases in `apps/api/tests/billing/verify.integration.test.ts` run in `pnpm run test:db`. Only review catches a new owner route that passes `guests: true` without a product reason.
- Mobile tests await async Testing Library queries and utilities.
  - Enforced by (lint): `testing-library/await-async-queries`, `await-async-utils`, `no-await-sync-queries` and `no-promise-in-fire-event`, with cases in `lint-rules.test.mjs`
- Native SQLite journal files run in WAL mode. Web IndexedDB writes both journal stores in one `readwrite` transaction with `{ durability: 'strict' }`, so a committed save survives power loss.
  - Enforced by (test): `apps/mobile/src/data/journal/storage.test.ts` reads `PRAGMA journal_mode` from the saved file, and `storage.web.test.ts` checks the transaction IndexedDB receives. Each write opens a new connection that keeps the compiled FULL `synchronous` default, and `app.config.test.ts` fails when an `expo-sqlite` plugin entry sets `customBuildFlags`.
- React can restart an effect and keep the state-owned runtime. Cleanup parks activity and client work without erasing recoverable input, and foregrounding reconnects the current runtime.
  - Enforced by (test, written): `parks memory-only activity across identity changes and reuses the same repository on recovery` in `apps/mobile/src/app-support/providers/activity-runtime.test.ts`, the effect-replay cases in `AppProvider.lifecycle.test.tsx` and `pauses provider refresh on background, refreshes on foreground and releases listeners on unmount` in `AppProvider.test.tsx` cover parking and foreground refresh. A restarted effect whose foreground reconnect is missed is caught only in review, because a test that reproduces it needs fragile timing (#342).
- Native full-screen content uses safe areas measured above the stack on the first frame and never adds the same inset twice. Web uses the root measurements with the inner inset edges off, and Android keeps dialog-owned measurement because its window bounds can exclude system bars. `DayEntryList` keeps zero trailing padding, so the last row meets the viewport and the bottom safe area stays outside the list.
  - Enforced by (test): In `apps/mobile/src/features/challenges/ChallengeScreen.test.tsx`, `keeps navigation mounted behind an opaque full-screen active view and refuses implicit dismissal` runs on web and fails when the inner surface keeps an inset edge, and `keeps Android modal-owned safe areas when its bounds exclude system bars` covers Android. `keeps trailing padding at zero` in `apps/mobile/src/features/progress/day-details/entries/DayEntryList.test.tsx` fails on any bottom, vertical or block-end padding.
- The route tree matches the root stack.
  - Enforced by (test): `scripts/quality/routes.test.mjs`
- The Motion, Haptics and Appearance providers render only in the root layout, above `AppProvider`, because these preferences belong to the installation, not to an account. Navigation keeps protected history private. The root keeps its explicit `access` anchor, the `access` gate stays first and unguarded, an unknown link's Go home enters `/access`, the challenge routes share a group with no nested layout, and every `app/account/` route but `sign-in` only redirects to `/recovery`.
  - Enforced by (test, lint, written): `scripts/quality/routes.test.mjs` checks the provider nesting across mobile source in every `.ts`, `.tsx`, `.js` and `.jsx` file, that each preference provider renders exactly once and never through `createElement()`, the gate's position and the missing `(challenge)` layout. `apps/mobile/src/app-support/AccountToolRedirects.test.tsx` opens each old account route and expects `/recovery`. `NavigationRoutes.test.tsx` fails without the anchor or with `access` under a guard, and it and `fallbacks/RouteFallbacks.test.tsx` fail when Go home leaves `/access`. The nesting check matches the literal JSX tag, so `no-restricted-syntax` in `apps/mobile`, tests exempt, flags `AppProvider`, `MotionPreferencesProvider`, `HapticsPreferencesProvider` or `AppearancePreferencesProvider` under an import alias, a renamed or default re-export, a dotted member or namespace read, a destructured key or a variable, with cases in `scripts/quality/lint-rules.test.mjs`. Only review catches a bracket read such as `Providers['AppProvider']`, a provider rendered through `jsx()`, `jsxs()` or `cloneElement()`, and key, code or transfer UI added outside `app/account/`.
- Applied migrations stay immutable. `apps/api/tests/db/fixtures/applied-migration-hashes.json` lists every `apps/api/drizzle/meta/_journal.json` entry in order. An entry sits under `unapplied` until a hosted database runs it, then under `applied` with its SHA-256 and journal `when`.
  - Enforced by (test, written): `apps/api/tests/db/migration-metadata.test.ts`. Only review catches an entry left under `unapplied` after a hosted run, one moved back to `unapplied`, or a migration edited together with its pin. `apps/api/scripts/staging-release-guard.ts` still refuses a changed applied migration at deploy.
- New code goes with the owner of its responsibility.
  - Enforced by (written): [Placement and move rules](#placement-and-move-rules)
- Do not disable a lint rule inline, weaken the lint config, silence an unexpected warning or remove an assertion to make a check pass.
  - Enforced by (test, written): `scripts/quality/lint-rules.test.mjs` and `scripts/quality/import-boundaries.test.mjs` fail when a rule they cover is turned off: the promise, exhaustive-switch, throw, type-assertion, redundant-union, deprecated-API, git-output, React and Testing Library rules and `justgo/import-boundaries`. Inline suppressions (8 in 4 files today), silenced warnings and removed assertions are caught only in review.
- Local links and `.md` file mentions in tracked Markdown, backticked or plain, point at files that exist. A line that says "git history" may name a deleted file, and a line marked "(planned)" may name a file the plan will create.
  - Enforced by (test): `scripts/quality/doc-links.test.mjs`, with `outsideRepoPrefixes` for pstack and `.local/` paths that name no tracked folder
- CI keeps its job shape, SHA pins and prerequisites, and no job relies on ignored `.env` files.
  - Enforced by (test, CI): `scripts/quality/ci-workflow.test.mjs` and actionlint in the CI `static` job
- Each external action's SHA pin is followed by its release version, as in `# v7.0.1`. Expo Doctor runs live in `pnpm run check`, the CI `dependencies` job and the daily `dependency-health.yml`, so no offline mode, skipped check or exclusion hides a metadata finding.
  - Enforced by (test, written): The pin case in `scripts/quality/ci-workflow.test.mjs` reads every `.yml` or `.yaml` workflow and every composite action and fails on a pin with no `# vX.Y.Z` comment. The same file fails on an entry in `.github/actions`, dotfiles such as `.DS_Store` aside, that is not a folder with an `action.yml`. Its Expo Doctor case fails when a workflow or action key or value, not a YAML comment, names `EXPO_OFFLINE`, `EXPO_NO_DEPENDENCY_VALIDATION` or an `EXPO_DOCTOR_*` variable other than the opt-in `EXPO_DOCTOR_ENABLE_DIRECTORY_CHECK`. The `doctor` script sets `EXPO_NO_DOTENV=1`, so an ignored local `apps/mobile/.env` cannot skip a check, and unsets `EXPO_OFFLINE`, `EXPO_NO_DEPENDENCY_VALIDATION` and every `EXPO_DOCTOR_*` variable but the opt-in, so a shell export cannot either. The doctor case in `scripts/quality/mobile-verification.test.mjs` runs that script against a fake `expo-doctor` and fails on any argument or `EXPO_*` variable besides `EXPO_NO_CACHE=1` and `EXPO_NO_DOTENV=1`, and on `expo.doctor` or `expo.install.exclude` in `apps/mobile/package.json`. Its clearing case in the same file fails when a shell-exported skip variable reaches `expo-doctor`. Only review catches a version comment that names the wrong release for its SHA.
- Deletion receipts, subject tombstones, deleted IDs and revoked proof digests survive the identity purge and a restore. Every schema table, and every column of a ledger table, is either replayed by the recovery ledger or listed as dump-only.
  - Enforced by (test): `scripts/backups/ledger-coverage.test.mjs` checks `ledgerTables`, `dumpOnlyTables` and `dumpOnlyLedgerColumns` in `scripts/backups/snapshot.mjs` against the tables in `apps/api/src/db/schema/`. `apps/api/tests/db/recovery-ledger.integration.test.ts` runs one tombstone per ledger table through the purge and `reconcileLedger`.
- Tests, journeys and drives use only loopback `justgo_test` and synthetic fixtures. No fixture request reaches a hosted API.
  - Enforced by (architecture, test): The `localTestDatabaseUrl` guard in `apps/api/scripts/local-test-database.ts`, the loopback guards in `e2e/support/environment.ts` and the request fence in `e2e/support/fixtures.ts`. Their tests are `apps/api/tests/db/rehearsal-target.test.ts`, `e2e/network-isolation.spec.ts`, `e2e/cleanup-isolation.spec.ts` and `scripts/journeys/journey-command.test.mjs`.
- A download reads every completion and version page against one data epoch, asking for each page with the previous page's cursor. It fails on a changed epoch, a repeated cursor or more than 50,000 records across both kinds, and then writes nothing locally and uploads nothing.
  - Enforced by (test): The download cases in `apps/mobile/src/data/cloud/coordinator.test.ts` serve pages from a fake that checks each requested cursor and has no extra page. Each fault, including an epoch change inside one kind, a cursor cycle and a server that keeps paging, rejects with no storage write, no local change and no upload. Exactly 50,000 records pass the cap and reach the first local write.
- One delete-all intent resets the server at most once, removes everything the server held when the intent was saved, and finishes on a crash-free retry. This holds when an ordinary sync, such as the one guest adoption runs, happens between attempts of a pending intent.
  - Enforced by (test): `apps/mobile/src/data/cloud/coordinator-deletion.model.test.ts` runs every schedule of up to 2 crashes or lost acknowledgements, 2 other-device events and 1 ordinary sync against `CloudDataCoordinator.deleteData`, the runtime's `clearData` and a model of `deletion.ts`. [`verify-delete-all-retry`](.claude/skills/verify-delete-all-retry/SKILL.md) owns its bounds and upkeep.
- Deck and venue preferences stay on the phone. When the phone's collection moves into the account that signs in, its deck moves with it. Completion uploads, journal sync, iCloud records and the data export carry none of them, so the server never holds a deck to download.
  - Enforced by (test): The `keeps saved deck order and venue out of` cases in `apps/mobile/src/data/cloud/coordinator.test.ts`, which sends every completion upload since #293 retired the legacy sender, `apps/mobile/src/data/cloud/icloud-coordinator.test.ts` and `apps/mobile/src/features/settings/export/data-export.test.ts` save decks, run the real path and fail when its payload carries a `selected` or `orders` key, the saved order or the saved venue. The coordinator cases cover ordinary sync, import and guest adoption, and the export's strict `data.json` check already refuses a deck key, so its case adds only a new archive file. The `keeps the phone deck on the phone` cases in `apps/mobile/src/app-support/providers/activity-runtime.managed.test.ts` and `e2e/deck-continuity.spec.ts` fail when adoption drops the deck. Analytics stays uninstalled (its row below). A deck field under another name is caught only in review.
- Data actions wait for the user and history on the phone is kept. Import needs no sign-in and adds any valid backup to the phone's current collection. Returning from the sign-in that delete-all asks for never deletes, imports or opens a picker by itself. Leaving for Files keeps a pending pick's guest or account owner. No data mode prunes earlier-day history.
  - Enforced by (type, test): `DataMode` in `apps/mobile/src/data/activity/model.ts` allows only `local` and `cloud`, and `AccountRepository` has no pruning path since the legacy data mode was retired (#293). `apps/mobile/src/features/settings/data/SettingsDataScreen.test.tsx` covers the sign-in return and Files trip cases, and the `local` and `cloud` rollover and relaunch case in `apps/mobile/src/data/activity/local-collections.test.ts` fails if pruning comes back.
- Delete-all keeps the account signed in on its other devices and keeps its access grant, today free access for everyone and with `BILLING_ENABLED` on a saved Apple subscription, for both `/v1/access` and uploads. In managed mode the API still renews legacy sessions and replays a renewal or a pending legacy deletion under its original proof.
  - Enforced by (test): Cases in `apps/api/tests/data-sync/sync.integration.test.ts`. The devices case fails when delete-all revokes another legacy session. The access cases, free and paid, fail when delete-all ends the account or when `/v1/access` or upload eligibility depends on cleared data. The legacy case fails when managed mode rejects renewal, renewal replay or legacy deletion, or loses the original-proof receipt.
- The API still defaults to its legacy identity mode. Managed mode refuses exactly the legacy key, code, device and transfer administration routes and new bootstrap or transfer sessions, and keeps `GET /v1/sessions/current`, `POST /v1/sessions` and `DELETE /v1/account`. Mobile has no legacy data mode since #293, but it keeps finishing a saved legacy deletion, renewing the exact legacy proof, reusing a frozen exchange proof, honoring linked-owner markers and reading the legacy secure vault.
  - Enforced by (test, written): `apps/api/tests/http/routing.test.ts` fails when the routes only legacy mode registers differ from the retired list, so a re-enabled or new legacy-only route fails, and when bootstrap or transfer sessions stop getting 410 in managed mode or stop reaching the identity service in legacy mode. `apps/api/tests/build-app.test.ts` fails when the default config, or the runtime wiring of `MANAGED_AUTH_ENABLED`, serves the managed contract. The legacy case in `sync.integration.test.ts` covers recovery, renewal and replay. On mobile, `apps/mobile/src/app-support/identity/auth/managed-controller.test.ts` fails without the saved-deletion, frozen-proof or linked-owner path, and `auth/legacy-link-proof.test.ts` without renewal. `apps/mobile/src/app-support/identity/vault.test.ts` fails when the vault stops reading the native Keychain, and `apps/mobile/src/app-support/providers/AppProvider.token-canary.test.tsx` fails when the managed identity factory stops reading the legacy vault. Only review catches a legacy administration route added to both modes, the native Swift Keychain module (device acceptance), and dropping recovery items or device-only session proposals before linking or deletion reconciles them.
- Guest and account collection adoption, iCloud adoption, backups and imports never copy admission metadata. iCloud consent belongs to one route visit, one collection and one Apple account through the final preference write.
  - Enforced by (test, written): `never copies guest admission metadata into the adopting account` and its `account` case in `apps/mobile/src/app-support/providers/activity-runtime.managed.test.ts` seed an approval in the source collection, run the real adoption (with its iCloud handover for a guest) and fail when any key outside the source holds an access entry or the approval, or the account upload carries it. The backup formats in `apps/mobile/src/data/backup/` are strict schemas with no admission field, so only review catches one added to them. In `apps/mobile/src/features/settings/data/SettingsICloudRow.test.tsx`, `keeps consent and an activation to the route visit that started them` fails when consent survives a blur or an activation commits after one, and the collection and Apple-account cases cover the rest.
- The legal reader records no agreement, and no route rebuilds a completion from its URL. Success and Reflection show only the local record their `attemptId` names.
  - Enforced by (test, written): `shows direct document links without mutations and enters guest mode only after Continue` in `apps/mobile/src/app-support/acceptance/AcceptanceScreen.test.tsx` fails when reading Terms or Privacy enters the app, and the `without legal confirmation` cases in `NavigationRoutes.test.tsx` open every product and account route with no confirmation. `does not show a different attempt or the old account result` in `apps/mobile/src/features/challenges/success/SuccessScreen.test.tsx` fails when an `attemptId` with no local record shows a result. Only review catches a legal screen that stores an agreement, and a route parameter that carries completion fields.
- Each screen copy the Privacy Policy promises stays on that screen. Today that is the cloud-sync explanation before Apple or Google sign-in, on Welcome and the provider sign-in screen.
  - Enforced by (test, written): `scripts/quality/policy-copy.test.mjs` in `pnpm run test:architecture` lists each promising clause of `docs/legal/PRIVACY_POLICY_DRAFT.md` with the screens and copy that keep it. It fails when the clause or a screen's copy changes. It reads source text, so the cloud-sync copy also has render cases in `WelcomeScreen.test.tsx` and `ProviderSignInScreen.test.tsx` that fail when it stops rendering or renders below a provider button. Only review catches a new policy clause that promises copy and is missing from that list.
- Every sign-in brings the phone's current collection, guest or another account's, into the account that signed in (#492). The adoption copies the source only after its accepted completions and reflections save and every stopped source or target sync settles. A completion still saving reaches the account, and its caller sees success. A reflection that fails to save fails the adoption and keeps the source for a retry. An accepted sync clear, including the source account's own delete-all from another device, delays the copy. An interrupted copy stays bound to the owner it started with, and the source is erased only after the copy saves. An account source keeps its iCloud records under its own account.
  - Enforced by (test): Cases in `apps/mobile/src/app-support/providers/activity-runtime.managed.test.ts`. One fails for each await removed from `AccountRepository.withDataMigration` (accepted completions, accepted reflections) or from the `settled()` calls in `mergeGuestData` (source iCloud, source cloud, target cloud and target iCloud coordinators). In `apps/mobile/src/app-support/identity/auth/managed-controller.test.ts`, `brings a signed-out account collection into whichever account signs in next (#492)` fails when another account's sign-in opens its own journal instead, `keeps an interrupted account collection adoption bound to its first verified owner until it finishes` when a different owner takes over a pending copy, and `selects the adopting account before retiring the previous account collection and resumes retirement after restart` when the source outlives a restart after its copy.
- A runtime built before hydration finishes reads the current snapshot when it connects, just before or just after it subscribes. Hydration or accepted input that lands between construction and connection still reaches it. Today that covers the app runtime from `createAppRuntime()`, which connects identity to the activity runtime and client, the reflection controller, the `useAccountDeletionDialog` focus effect and `ChallengeController.changeAccount()`.
  - Enforced by (test): The `connects to identity that hydrated after runtime construction` case in `apps/mobile/src/app-support/providers/AppProvider.test.tsx` fails when the runtime's `subscribe()` skips its first `sync()`, skips the client update in it or drops the identity subscription. The `reconciles saved local writing when hydration finishes before subscription` case in `apps/mobile/src/features/reflections/controller.test.ts` fails when `ReflectionController.connect()` skips its first `refresh()`. The `reconciles a deletion restored between construction and subscription, then unsubscribes` case in `apps/mobile/src/app-support/identity/deletion/DeleteAccountScreen.test.tsx` fails when the deletion dialog skips its `reconcile()` after subscribing, and 8 cases under `apps/mobile/src/features/challenges` fail when `changeAccount()` skips the `read()` after saved preferences load. Only review catches a new runtime with this lifecycle that has no such case.
- Prove a user-facing change on the running app. Interactive checks use the built-in browser pane, not an outside Chrome window. A screen that a design board draws is compared with the board side by side in each theme, and every difference is fixed before the task ends.
  - Enforced by (skill): [`verify-justgo`](.claude/skills/verify-justgo/SKILL.md) drives and its doctor, and its "Compare with the design board" steps
- Use current Expo and library APIs.
  - Enforced by (lint, type, CI, test, written): `@typescript-eslint/no-deprecated` in `pnpm run lint`, `pnpm run typecheck` against the installed packages, Expo Doctor in `pnpm run check`, the CI `dependencies` job and the daily `dependency-health.yml`, and the saved journeys. `eslint-suppressions.json` lists the deprecated calls that predate the rule, and lint fails on a new call or a stale entry. The Expo docs bullet in the [repository map](#repository-map-and-common-commands) covers the judgment calls.
- Diagnostics carry no private text.
  - Enforced by (test, written): The Sentry payload tests in `apps/mobile/src/app-support/diagnostics/event.test.ts`. [Security and privacy](#security-and-privacy) covers the rest.
- Identity, writing, recovery and deletion never depend on diagnostics delivery. An error reaches the route fallback, which reports it, and a reporting failure never replaces the original error or blocks the work.
  - Enforced by (lint, test, written): `justgo/import-boundaries` stops routes in `app/`, `app-support/identity`, `app-support/providers`, `app-support/saving`, `data` and `features` from importing `app-support/diagnostics`, with cases in `scripts/quality/import-boundaries.test.mjs`. In `apps/mobile/src/app-support/diagnostics`, `isolates initialization and capture failures and deduplicates the same React error` in `reporter.test.ts` and `isolates thrown fetch and HTTP failures, then permits a later diagnostic` and `aborts stalled requests and drains without leaking timers or throwing` in `transport.test.ts` keep reporting from throwing. Only review catches a dependency that a provider or another `app-support` module passes in, and an import of another `app-support` module, such as one in `fallbacks`, that re-exports a diagnostics module.
- Session tokens, Supabase refresh tokens, the Apple ID token and nonce, and legacy credential secrets never reach AsyncStorage, the journal, exports or diagnostics.
  - Enforced by (test, written): `apps/mobile/src/app-support/providers/AppProvider.token-canary.test.tsx` builds the real identity factory, Supabase client and vault on mock native Keychains, then runs legacy recovery, sign-in, sync, a 401 renewal, export, an error report, sign-out, a guest adoption, a provider switch and account deletion. It fails on any 16-character run of a secret, raw or base64 in any case, in any AsyncStorage write or journal row written during the run, the export ZIP or the Sentry envelope of a hostile event. Web sessionStorage, shorter fragments and other encodings are caught only in review.
- Requests never carry a bearer secret in a path, query or cookie, and responses never carry a new one. Bearer auth uses the security scheme, so no operation declares an `Authorization` or `Cookie` header. The account deletion receipt's credential digests are the one secret-shaped response field.
  - Enforced by (test): `packages/contracts/src/openapi.test.ts` walks both generated OpenAPI documents through `$ref`, compositions, `not`, items, maps, `patternProperties` and record keys, and reads parameters and response headers given as a `$ref`, a schema or `content`. It fails on any cookie parameter, an `Authorization` or `Cookie` header parameter, a secret-named path template, path or query parameter, response header or response field at any depth, and a `secretSchema` or transfer-code pattern outside request bodies and header parameters. A secret name contains token, secret, bearer, credential, recovery, proof, password, passphrase, API key, session, JWT, nonce, authorization or cookie, or the word OTP, in any case or separator, and does not end in the word id or ids. A secret-named list of records with an `id`, such as the credential list, is checked field by field. The walk does not enter `if`, `then`, `else`, `contains`, `dependentSchemas`, `unevaluatedProperties`, callbacks or webhooks, which the generated documents do not use today. Other names, encodings and those keywords are caught only in review.
- Each operation in both generated OpenAPI documents lists the 400, 413, 415 and 503 its route can return, with their error codes, and the route returns nothing it does not list for invalid input, an oversized or non-JSON body, or a failing dependency. Invalid requests keep their 4xx status, and transient service failures return 503 `UNAVAILABLE`.
  - Enforced by (test): `apps/api/tests/http/openapi.test.ts` drives every documented operation of both documents through the real Hono app with no database: invalid path, query and body input, a body over 4 MiB, bodies at and one byte past the limit each operation's 413 names (32 KiB or 4 MiB), an XML body, a run with the rate limit and the guest reader failing, and a run with the rate limit open and the database and managed verifier failing. It fails when an operation lists the probed status and returns another, returns a status or code its operation does not list explicitly, rejects a body at its documented limit or accepts one past it, when no operation lists the probed status, when the second failing run no longer reaches the managed verifier or, with billing off, the guest reader, when an operation in it that lists 503 reaches no dependency, or when a write operation, except the two billing routes that check their own secret, has no valid input for it. With billing on, it fails when a guest route reads any dependency or answers other than `unpaid` and 403 `ACCESS_REQUIRED`. `operation()` and `withParameters()` in `packages/contracts/src/openapi.ts` add 400 to each operation that declares input and 503 to each one `operation()` builds. Statuses left to `default` (401, 403, 404, 409, 429), a failing entitlement or upload reader and any other dependency a route reaches only after the database or another dependency succeeds, and client parsing are caught only in review.
- Managed sessions are stored only through `createAuthStorage()`, in their own `WHEN_UNLOCKED_THIS_DEVICE_ONLY` keychain service. Secrets are 32 bytes from `getRandomValues` through `randomSecretHex()`, never `getRandomBytes`.
  - Enforced by (test, lint): `apps/mobile/src/platform/auth/auth-storage.test.ts` checks the options SecureStore receives, and `justgo/import-boundaries` keeps `expo-secure-store` in that adapter. `random-secret.test.ts` checks `randomSecretHex()`, including two-digit hex for bytes below 0x10. Outside the generator and tests, `no-restricted-imports` bans the `expo-crypto` random functions, `justgo/import-boundaries` allows only static `expo-crypto` imports, `no-restricted-globals` bans the global `crypto`, and `no-restricted-properties` bans a `crypto` read off any object, so an alias of the global object such as `const host = globalThis` is caught too. Only review catches `Reflect.get` and a property name built at runtime. Lint cases are in `import-boundaries.test.mjs` and `lint-rules.test.mjs`.
- Mobile loads `@sentry/*` packages only in its four diagnostics modules, because a new Sentry API needs a privacy review, and Supabase only in `managed-auth.ts`, so application data goes through the API. Mobile code adds no `SafeAreaProvider`, no Zustand `persist` middleware, and no `FlatList` or other virtualized list beside `DayEntryList`.
  - Enforced by (lint, written): `justgo/import-boundaries` keeps `@sentry/*` in `app-support/diagnostics/{event,reporter,start,transport}.ts`, apart from the serializer `metro.config.mjs` loads and the version `plugins/with-sentry-privacy.cjs` reads, and `@supabase/*` in `managed-auth.ts`, in TypeScript and JavaScript files alike, and allows only static `react-native`, `@react-native/virtualized-lists`, `react-native-safe-area-context` and `zustand/middleware` imports, so a `require()` or `import()` of a list path fails even when it reads no banned name. `no-restricted-imports` bans the named imports from shared lists in `eslint.config.mjs` that each override repeats. In `day-details`, it bans `FlatList`, `LegacyFlatList`, `SectionList`, `VirtualizedList` and `VirtualizedSectionList` from `react-native`, `react-native-gesture-handler` and `react-native-web`, and any import from `@react-native/virtualized-lists`, `react-native/Libraries/Lists/` or the `Animated*List` components in `react-native/Libraries/Animated/components/`. There `no-restricted-properties` bans a member read of any of those names, such as `Animated.FlatList`, and `no-restricted-syntax` bans one as a JSX tag, such as `<Animated.SectionList>`, while it repeats the route and feature syntax bans. Tests are exempt. Lint cases are in `import-boundaries.test.mjs` and `lint-rules.test.mjs`. The `calls no native Sentry API but start` case in `apps/mobile/plugins/with-sentry-privacy.test.ts` fails when the generated Swift calls any `SentrySDK`, `scope` or `span` member but `SentrySDK.start`, so native user, segment or replay scope, manual spans and attachments need a privacy review. Only review catches new Sentry calls inside the four diagnostics modules, other native Sentry additions in `with-sentry-privacy.cjs` such as a new event field, Supabase table calls in `managed-auth.ts`, `SafeAreaInsetsContext.Provider`, deep package paths such as `react-native-safe-area-context/src/...`, a virtualized list that `day-details` imports from a wrapper module outside it, such as a `components/` file that re-exports `FlatList` under another name, a list read by `Reflect.get(Animated, 'SectionList')` or a computed key such as `Animated[key]`, and a named import that `no-restricted-imports` bans written in a JavaScript file.
- Product analytics and tracking stay uninstalled. No workspace declares, resolves or loads an analytics or tracking SDK until Phase 17 reviews the real permission and collection design. Superwall is the one exception, which the [Phase 16 plan](docs/implementation-plan/phase-16-billing.md) (P16-7 and Appendix C) sets: a billing SDK at `superwallOnly` tracking, whose paywall and purchase events go only to Superwall, as [Billing and Superwall](docs/legal/DATA_INVENTORY.md#billing-and-superwall) records.
  - Enforced by (test, lint, written): `scripts/quality/analytics-packages.mjs` holds the one list of analytics and tracking packages, including the App Tracking Transparency prompt packages. `scripts/quality/analytics-packages.test.mjs` fails when a tracked `package.json` declares one or `pnpm-lock.yaml` resolves one, directly or transitively. So the umbrella `firebase` package fails it, because it resolves `@firebase/analytics`. `justgo/import-boundaries` fails on an import, re-export, `import()` or `require()` of one in the TypeScript and JavaScript files of `apps` and `packages/contracts`, tests included, with cases in `import-boundaries.test.mjs`. It allows other subpaths of a listed package, such as `firebase/app`. Each error names the Phase 17 review. `apps/mobile/src/app-support/billing/superwall.test.ts` fails when the Superwall configuration stops passing `eventTrackingBehavior: 'superwallOnly'`, and `justgo/import-boundaries` keeps `expo-superwall` in `app-support/billing`. Only review catches an SDK missing from the list, a Superwall dashboard integration turned on, a hand-written event client over `fetch` and a native SDK added outside npm, such as a CocoaPod from a config plugin.
- Mobile query keys come from `accountKey()`, so one account's cached data never serves another. Mobile code never calls `import()`, so opening saved data never waits on a development split-bundle request. Features and routes never clear or replace local data themselves. Only `ActivityRuntime.deleteAllData()` and `importData()` do.
  - Enforced by (lint, written): `no-restricted-syntax` in `apps/mobile`, tests exempt, flags `import()` and a `queryKey` property or a positional `QueryClient` key (`getQueryData`, `setQueryData`, `getQueryState`, `getQueryDefaults`, `setQueryDefaults`) that is not an `accountKey()` call, an array that starts by spreading one, or a variable. A key or method written as a plain name, a string or a template with no expressions counts. It also flags any read of one of those methods that is not a direct call, such as `.call`, `.apply`, `.bind`, `Reflect.apply` or a destructured method, and a `Reflect` call that names one. In `features` and `app` it also flags `clearData`, `erase`, `restoreJournal`, `mergeCompletions`, `mergeSyncedJournal`, `observeDataEpoch` and `withDataMigration` as a member, a destructured key, or any string or plain template with that exact text, which covers `Reflect.get`. The route and feature block repeats the shared mobile list in `eslint.config.mjs`. Cases are in `lint-rules.test.mjs`. Only review catches a variable that holds an unscoped key, a `queryKey` or `QueryClient` method named through a variable such as `queries[method](key)` or `{ [name]: key }`, a name built at runtime such as `'clear' + 'Data'`, `import()` through `eval` or `new Function`, these data calls in `app-support` and `dev`, and all of these in a JavaScript file.
- Screens stay accessible.
  - Enforced by (test, written): Role and accessible-name queries in component tests, journeys and drives fail when a queried label goes missing. [Accessibility](#accessibility) covers the rest.
- A bug found outside the task is filed with `bug` and one of `agent-fix`, `needs-decision` or `blocked`. Each known-bug test (Jest `.failing` or Vitest `.fails`) names its issue as `#NNN` or the issue URL. A decision trail records each filed bug in a `bug` row.
  - Enforced by (test, written): `scripts/quality/known-bugs.test.mjs` fails on a tracked known-bug test with no issue reference in its title or the comment above. A trail's `bug` rows, and the issue's real labels, are caught only in review.
- Long or step-away runs keep a decision trail at `.local/decision-trails/<run>.tsv` and end with an audit and a separate review in `<run>.review.md`. A run writes only to its own trail and records other sessions' events there, never into another session's trail.
  - Enforced by (written): Nothing. It is a judgment call.
- Hand work to another session with a brief that names the goal and points at the PRs and the decision trail (pstack's session-pickup playbook). Pause with pstack's pause-safely playbook: a `wip:` commit and a short resume note that points at the trail. A long coordinator hands itself off to a fresh session at a milestone, and multi-step browser walkthroughs run in their own short session, without waiting for Anthony to ask, as [Agent effort](#agent-effort) says. A main session at 150k context starts no more agents, and a subagent at 170k stops and returns a hand-over note.
  - Enforced by (hook, test, written): The `PreToolUse` hook `.claude/hooks/context-handoff.mjs` reads the newest usage from the end of the session's or the subagent's own transcript. In the main session it denies only `Agent`, and in a subagent every tool but `SubagentHandback`. It allows the call when it cannot read the transcript. Cases are in `scripts/quality/context-handoff-hook.test.mjs`. Choosing the milestone, the resume note and browser sessions are judgment calls.
- Verifiers run on Opus. A verifier whose PRs are all small by the `verify-batch.mjs` rule, where a sensitive file whose patch only rewords user-facing strings in mobile TypeScript does not count as sensitive, and a re-check of one named, docs- or tests-only, non-sensitive PR, run on Sonnet. Decision-trail reviews and non-sensitive audits run on Sonnet. Any other `Agent` helper keeps Sonnet only when its description starts with a routine kind (Research, Inventory, Docs pass, Docs-only, Lint fix, Format, Formatting fix, Copy change) or a pstack Sonnet role name, and other non-Opus models are rewritten to Opus. A hook failure blocks the call.
  - Enforced by (hook, test): The `PreToolUse` hook `.claude/hooks/verifier-model.mjs`, which rewrites the `Agent` call's `model`, with cases in `scripts/quality/verifier-model-hook.test.mjs`. `scripts/quality/copy-only.mjs` decides a copy-only patch, with cases in `copy-only.test.mjs`, and fails closed on a missing patch (GitHub omits large ones), a rename, a changed template expression or code token, a string that does not read like prose, and text the code compares or looks up, also when Prettier wraps the comparison onto the line just above or below. It reads only string literals, so a change to JSX text or comments stays sensitive. Only review catches prose-shaped text the code uses as data in a way the check does not list.
- Agents never set the `model` of a session they start. A session inherits its parent's model, and Anthony picks another one himself. A session on the Mac mini starts inside its JustGO checkout, `/Users/anthony/Documents/apps/justgo`, so JustGO's settings, hooks and compaction window load.
  - Enforced by (written): Nothing. It is a judgment call.
- A session started in the main checkout runs the current hooks and settings, and its checkout stays current during the session. On `main` with no tracked changes, the checkout fast-forwards to `origin/main` at session start and before each `Agent` call or Bash `git worktree add`, and asks for a restart when the update changed `.claude/` or the root agent instructions. At session start it otherwise says how far behind it is and why it was not updated. Before a tool call it fetches at most once a minute and warns about nothing. It never resets, stashes or touches untracked files, never blocks a session or a tool call, and leaves linked worktrees alone.
  - Enforced by (hook, test): The `SessionStart` and `PreToolUse` (`Agent|Bash`) hook `.claude/hooks/sync-main.mjs`, which stays silent when offline or up to date and returns no permission decision, with cases against temporary repositories in `scripts/quality/sync-main-hook.test.mjs`. It finds `git worktree add` in Bash text with `shellText()` from `.claude/hooks/shell-text.mjs` (cases in `scripts/quality/shell-text.test.mjs`), so a worktree that a script creates is not preceded by a sync.
- Agents never change the git stash. Every worktree shares one stash, so one agent's `pop` can apply another agent's changes. Set work aside with a `wip:` commit on your own branch and undo it with `git reset --soft HEAD~1`. `git stash list` and `git stash show` stay allowed.
  - Enforced by (hook, test): The `PreToolUse` (`Bash`) hook `.claude/hooks/no-git-stash.mjs` denies the call with that advice, with cases in `scripts/quality/no-git-stash-hook.test.mjs`. It reads git through `gitCommands()` in `.claude/hooks/git-commands.mjs`, which reads the command with `shellText()` and finds `git` after shell keywords such as `if` and `do`, assignments, redirections, a leading `\` and wrappers such as `sudo`, `timeout` and `xargs`, and skips git's own options, including `--git-dir <path>`. So a stash run by a script, an alias, `eval`, a quoted `sh -c` string or another wrapper is caught only in review. After a wrapper it takes any later `git stash` word as the command, so `time echo git stash` is denied too. It never blocks on its own failure.
- Agents stage the files they changed by name, never everything in the folder. Sessions can share a folder, so `git add -A`, `git add --all` and `git add .` can stage another session's work or a stray file. Run `git status --short` first. A folder you own and `git add -u` for tracked files stay allowed. No tracked file is empty: a zero-byte file is a stray placeholder or a redirect that wrote nothing, so give a file that must exist a line saying why.
  - Enforced by (hook, test): The `PreToolUse` (`Bash`) hook `.claude/hooks/stage-by-name.mjs` denies `git add` with `-A`, `--all`, `--no-ignore-removal` or a prefix git accepts for one (`--al`), or with a whole-tree or upward pathspec such as `.`, `..`, `:/` or `*`, quoted or not, unless it is a dry run (`-n`) or `-u`, reading git through the same `gitCommands()`, with cases in `scripts/quality/stage-by-name-hook.test.mjs`. It never blocks on its own failure. `scripts/quality/empty-files.test.mjs` in `pnpm run test:architecture` fails on any empty tracked file. A stray file staged by name, or a whole tree staged by a script, an alias or a quoted `sh -c` string, is caught only in review.
- Every wait has a deadline. Wait for a condition with `node scripts/quality/wait-for.mjs --timeout <20m> --every <15s> -- '<check>'`, which exits 0 once the check succeeds and 124 at the deadline (at most 2 hours), not a hand-written `until` or `while` loop that sleeps. Such a loop runs forever when its check never comes true and outlives the session that started it in the background. A `for` loop with a fixed count, a `while read` loop over its input and a Monitor command, which Monitor kills at its own timeout, stay allowed.
  - Enforced by (hook, test): The `PreToolUse` (`Bash`) hook `.claude/hooks/bounded-waits.mjs` denies a Bash call with a `sleep` anywhere after a `while` or `until` loop that does not read its input, `time` loops included, with cases for the hook and the helper in `scripts/quality/bounded-waits.test.mjs`. It reads the command with `shellText()`, so a loop inside a script, a quoted `sh -c` string or a heredoc, and a loop that waits without `sleep`, are caught only in review. It never blocks on its own failure. `wait-for.mjs` kills its running check when a signal stops it and does not wait on output that a background child of the check holds open.
- When a chat starts or ends in the main checkout, a detached process removes each worktree under `.claude/worktrees/` that nobody needs: unlocked, with no changes or untracked files, no unique ignored files outside `.local/` (such as a key), its HEAD on a remote branch or its PR (the branch's, or the one a `ver-<n>` or `adv-<n>` name gives) merged or closed, no open PR on its branch or HEAD, no process inside, and no file outside `node_modules` changed for 2 hours. Before each removal, `refs/archive/worktrees/<name>` keeps its HEAD and its `.local/` is copied to `.local/archived-worktrees/<name>/`. It then moves the worktree to `.local/worktree-trash/` with `git worktree move` and removes it there, so the next sweep deletes what a removal killed or timed out partway left in that folder, unless `git status`, run through git's record of that worktree, shows more than deleted files. An untracked path counts as deleted when the main checkout ignores it, since a removal can delete a `.gitignore` before the files it ignores. It keeps a leftover git has no record of, a box that holds a file when its worktree folder is gone, and a box it cannot delete. A worktree git refuses to remove, or one changed since its check, moves back, or is locked in the trash when it cannot. When GitHub cannot be read, it keeps everything. It never forces a removal, never deletes a branch, and logs each removal with its commit to `.local/worktree-sweep.log`.
  - Enforced by (hook, test): The `SessionStart` (`startup`) and `SessionEnd` hooks start `.claude/hooks/sweep-worktrees.mjs --detach`, with cases against temporary repositories in `scripts/quality/sweep-worktrees-hook.test.mjs`. `--dry-run` lists what it would remove.
- Changes reach `main` only through a PR that passes `checks`, `description` and `verdict`.
  - Enforced by (GitHub): Branch protection on `main`, which also binds admins and blocks force-pushes and branch deletion. A required check added in GitHub settings is caught only in review.
- Agents merge only through `pnpm run merge:pr <n> --head <sha> [--auto]`. A PR that targets a branch other than `main` is refused until its parent merges. PRs that share a file merge one at a time: auto-merge armed first, then the earliest PASS verdict, then the lowest number. The script refuses a merge that would newly conflict an open PR earlier in that order, and first merges the latest `main` into a branch that is behind; only a direct merge waits for its checks. `node scripts/quality/merge-order.mjs` plans the order.
  - Enforced by (test, written): `scripts/quality/merge-pr.mjs` checks with `git merge-tree` and `verdict-patch.mjs`, fails closed when `gh`, git or the network fails, and pins each step to its head, with cases in `merge-pr.test.mjs`. A raw merge outside the script is caught only in review, and branch protection still holds it until `checks`, `description` and `verdict` pass.
- After a `PASS`, agents push nothing more to that PR but docs, tests and merges from `main`. A push that cannot wait disarms auto-merge first.
  - Enforced by (CI, written): A code push after a `PASS` cannot merge on that verdict, because the required `verdict` job fails when the newest verdict no longer covers the head (its rule below) and `merge:pr` pins every merge to the head a verdict covers. Pushing to an armed PR and waiting for the fresh verdict is caught only in review.
- Review rounds end, and shown defects get fixed. A `FAIL` must show a defect on a `Failure shown:` line: a check that broke on the head, a bug reproduced on the head, or a difference from the design board the change implements. Anything else is a note and the verdict is `PASS+NOTES`. A `PASS` or `PASS+NOTES` shows no defect, and a defect `main` already had goes on a `Follow-up:` line that the owner fixes in a follow-up PR. No verifier starts on an open PR whose `PASS` or `PASS+NOTES` still covers its head, or that already has 3 `FAIL` verdicts that show a failure. Anthony can ask for another round.
  - Enforced by (CI, test, written): `scripts/quality/verdict-status.mjs` in the required `verdict` job rejects a `FAIL` with no `Failure shown:` line and says to post `PASS+NOTES`, and rejects a `PASS` or `PASS+NOTES` that has one, with cases in `verdict-status.test.mjs`. The brief from `scripts/quality/verify-batch.mjs --brief` gives every verifier the defect and `Follow-up:` rules, with cases in `verify-batch.test.mjs`. A defect left in a note, a `Follow-up:` line nobody fixes, starting a verifier on a covered PR or past 3 shown `FAIL` verdicts, whether a shown failure is a real defect, and whether an `Another round:` line quotes Anthony are caught only in review.
- Small non-sensitive PRs share one Sonnet verifier, at most 4 PRs a batch, with a verdict comment on each PR.
  - Enforced by (test, written): `scripts/quality/verify-batch.mjs` lists the batches, with cases in `scripts/quality/verify-batch.test.mjs`. Starting one verifier per batch is a judgment call.
- Agents follow the [effort](#agent-effort) and [merge](#git-and-autonomy) rules.
  - Enforced by (written): Nothing beyond the verdict check below. Agents act through Anthony's GitHub account and a PR needs no approval, so review catches a break.
- The newest verdict covers the PR head. A commit pushed after it needs a fresh verdict, unless every file it changes is review-only in `verdict-patch.mjs` (Markdown, tests, `eslint.config.mjs` and Prettier config). Review-only files still get a review.
  - Enforced by (CI, test): The required `verdict` job in `.github/workflows/pr-description.yml` runs `scripts/quality/verdict-status.mjs`, and `.github/workflows/verdict-recheck.yml` reruns that job when Anthony's account posts or edits a verdict. Cases in `scripts/quality/verdict-status.test.mjs`. A missing or unreadable verdict fails. The format is in [Git and autonomy](#git-and-autonomy).
- A PR description has the pstack sections in order: `## Why`, `## What changed` (optional), `## Scope`, `## Tradeoffs` (optional), `## Blast Radius` (optional), `## Verification`. A bad description fails only `description`.
  - Enforced by (CI, test): `descriptionProblems()` in `scripts/quality/pr-description.mjs`, run by the required `description` job.

## Security and privacy

- Enforce authorization and ownership at server and data boundaries, validate
  external input and keep least-privilege access.
- Keep diagnostics useful through safe error codes and request identifiers. Never
  log credentials, recovery secrets or private reflection text.
- Add no production access bypasses. Keep secrets, credentials and real private
  reflections out of test artifacts, logs, issues and PR descriptions.

## Accessibility

Preserve labels, focus and keyboard behavior, scalable text, usable small-screen
layouts and reduced motion. Prove native accessibility on a native surface, as
[Proving a change works](#proving-a-change-works) describes.

## Git and autonomy

Agents work in pstack's Autopilot-full model, with these JustGO limits.

- **Small PRs.** Each PR is narrow, verified and lands on its own. Start each PR
  from `main`. Stack one on another only when it needs that PR's change, and then
  it targets that PR's branch. A phase is several small PRs, not one consolidated PR.
  Parallel agents each get their own worktree and branch, with one owner per branch.
- **One PR carries a change, its tests and its docs.** Put the tests that prove
  a change and the doc updates it makes necessary in the same PR as the code.
  Open a docs-only or tests-only PR only when Anthony asks for one, or when a
  wrong doc or a broken test blocks work. Add a test a verifier's note asks for
  to the same PR before it merges, since a tests-only push keeps the verdict.
  Attach a known-bug test to its issue rather than opening a PR for it alone.
  Keep other doc tweaks for a PR that already touches that doc.
- **PR descriptions use pstack sections**: Why, What changed, Scope,
  Tradeoffs, Blast Radius and Verification, in that order. The required
  `description` check enforces them.
- **Act without asking** on reversible work: commit, push your own branches, open
  ready (not draft) PRs, update them, reply to review threads, create or update
  GitHub issues, and rebase or `--force-with-lease` push your own unshared PR branches.
- **Stop and ask first** before irreversible work: force-pushing a shared branch
  (`main`, or a branch someone else works on), deploying, deleting data, or sending
  messages to users. Here "deploy" includes staging deploys, migrations against
  any database other than the local `justgo_test`, production releases, TestFlight
  or App Store submissions, and settings changes in outside services (Supabase,
  Cloudflare, Sentry, App Store Connect). With Anthony's go, a code-only staging
  test may deploy a reviewed tag to the staging Supabase function through
  `pnpm run release:staging:local --tag <tag> --operation deploy`, which
  dispatches the protected staging workflow. That go does not cover migrations,
  function secrets, production releases or merges. `--dry-run` deploys nothing
  and needs no go.
- **Do not contact providers.** Do not contact Vercel, Cloudflare or other providers
  about JustGO without Anthony's explicit instruction.
- **Never push to `main`.** Changes reach `main` only through a merged PR.
- **Keep the main checkout current.** Claude Code runs the hooks and skills from
  the main checkout, not from `origin/main`. When it is on `main` and clean, the
  `sync-main` hook fast-forwards it at session start and before each `Agent` call
  or `git worktree add`. A changed hook script runs on its next call, but changed
  settings or root agent instructions load only after a restart, and the hook says
  so. When the checkout is on another branch or has tracked changes, read repo
  facts with `git show origin/main:<path>` or `git grep <pattern> origin/main`.
  When a hook or gate fires on state your session does not own, check
  `git fetch -q && git rev-list --count HEAD..origin/main` in the main checkout
  first.
- **Merge only what is verified.** An agent may merge a PR directly once CI is
  green and an independent verdict from an agent that did not write it covers the
  current head. Auto-merge follows the next bullet instead. The required `checks`,
  `description` and `verdict` hold an auto-merge until a verdict covers the head. Green CI
  alone is not a verdict. Land
  stacks bottom-up, one PR at a time, and stop at the first PR without a verdict
  (pstack's Shipping playbook). Pin every merge to the head that a verdict
  covers, fresh or carried, with `pnpm run merge:pr <n> --head <head-sha>`,
  both direct and `--auto`. It passes `--match-head-commit`, so GitHub refuses
  a head no verdict covers. Agents merge only through that script. When the PR
  is behind `main`, the script first asks GitHub to merge `main` into its branch.
  It merges rather than rebases, because the squash-merge drops the merge commit
  and nobody has to force-push. It keeps the verdict only when
  `verdict-patch.mjs` says `carries` or `docs-tests-only`, waits for `checks`,
  `description` and `verdict` on the new head, and merges pinned to that head. On `re-verify`
  it stops, and a fresh verifier reviews the new head.
- **One verifier per PR, sensitive or not.** This replaces the full swarm in
  step 4 of pstack's `autopilot-full` playbook. At the code-ready head, one
  verifier that did not write the PR proves the behavior and posts the verdict.
  It runs on Sonnet when the PR is small and on Opus otherwise, as the
  verifier hook in [Agent effort](#agent-effort) decides.
  Each fix round gets a fresh verifier, as [Agent effort](#agent-effort) says.
  Sensitive PRs get the same one verifier. Run a swarm or `/pstack:interrogate`
  only when Anthony asks for one on that PR. The verifier reads the PR's CI for
  the full suites (install, typechecks, lint, architecture, workspace tests,
  `test:db`, journeys and exports) and does not rerun them locally. When CI has
  not finished, it waits for the result. It runs the focused tests for the
  changed behavior, drives a user-facing change with `verify-justgo`, and
  probes only what the change touches. It writes no fuzzer or broad sweep
  unless a concrete failure needs one, and any probe that runs generated shell
  text runs it with stub commands, never real programs such as `say` or `open`.
- **Review rounds end, and shown defects get fixed.** Only a shown defect
  blocks a PR, and a shown defect always does. A `FAIL` names it on a
  `Failure shown:` line: a command or test that broke on the head, a bug the
  verifier reproduced on the head with a drive, test or probe, or a difference
  between the head's screen and the design board the change implements. A
  risk, an inference, an untested surface, a wording gap or a missing case is a
  note, so the verdict is `PASS+NOTES`. Notes never start another round, and
  the PR merges with its notes in the verdict comment. The owner fixes a `FAIL`
  in the same PR. A defect that `main` already had goes on a `Follow-up:` line
  instead, and the PR merges. Its owner or the coordinator then fixes it in a
  follow-up PR in the same run, and does not end the run with it only noted.
  A follow-up that needs a product decision, a physical phone, a provider
  setting or a deploy gets an issue under the bug rules in
  [Where facts live](#where-facts-live) instead, and so does a deferred device,
  hosted or staging gate. A PR gets at most
  two fix rounds. After a third `FAIL`, stop and bring it to Anthony with what
  still fails. Another round past these limits runs only when Anthony asks, and
  its brief carries a line `Another round: <his words>`.
- **Batch small PRs under one verifier.** Before you start verifiers, run
  `node scripts/quality/verify-batch.mjs`. It lists the open PRs that need a
  verdict and groups the small ones, at most 4 PRs a batch. A small PR is not a draft, touches no sensitive path (a patch that only
  rewords user-facing strings in mobile TypeScript, by
  `scripts/quality/copy-only.mjs`, does not count) and no contracts,
  database, CI, dependency, `.claude` hook, skill or settings file, lint config
  or `scripts/quality` script outside its tests, and changes at most 150
  counted lines. Tests and Markdown do not count, except `AGENTS.md` and
  `docs/operations/`. Give each batch one verifier whose description
  starts with Verify and names every PR in it, as in `Verify PRs #7, #8`. It posts a separate
  verdict comment on each PR, so a `FAIL` holds only that PR. Every other PR
  keeps its own verifier. Start every verifier, batched or not, with the brief
  that `node scripts/quality/verify-batch.mjs --brief <n>...` prints, and add
  only a line or two on what the change is for.
- **Arm auto-merge when you open a PR.** Run
  `pnpm run merge:pr <n> --head <head-sha> --auto` right after
  opening the PR, and again after each push, pinned to the new head. A stacked
  PR waits: the script refuses any PR that targets a branch other than `main`,
  because nothing guards that branch and GitHub would merge it at once. Arm it
  after its parent merges and it targets `main` (#392). The
  required `verdict` check stays red until a readable `PASS` covers that head,
  so GitHub merges on its own once the verdict and CI are green. The agent does
  not wait for CI to merge. If the branch is behind `main`, `--auto` merges
  `main` in and checks the verdict as above, then arms on the new head without
  waiting for CI. Branch protection requires up-to-date branches, so on each
  push to `main` the `Update behind PRs` workflow
  (`.github/workflows/update-behind-prs.yml`) merges `main` into one armed PR
  at a time: the lowest-numbered behind PR whose head has a passing verdict,
  once no up-to-date armed PR is still on its way to merging. It also runs
  after each CI and PR description run, and rerunning the script does the
  same by hand. After a
  `PASS`, push nothing more to the PR. Those `main` merges are the one
  exception. Put later additions in a follow-up PR. If a push after
  a `PASS` cannot be avoided, run `pnpm run merge:pr <n> --disable-auto` first,
  and re-arm only after a fresh verdict covers the new head. A docs- or tests-only
  push keeps `verdict` green without a review. Also disarm with
  `--disable-auto` on Anthony's hold.
- **Sensitive PRs merge like any other.** Green CI and a `PASS` or `PASS+NOTES`
  that covers the head are enough, with no wait for Anthony. He can hold any
  PR, and a hold stops every merge until he lifts it.
- **A verdict covers a patch, not a commit.** Each verdict comment names the base
  and head it ran on, and whether the change is sensitive, in two lines of this
  form. The verdict is `PASS`, `PASS+NOTES` or `FAIL`, and either line may be
  bold. A `FAIL` adds a third line with the failure it shows:

  ```text
  Verifier verdict: FAIL on base `<base-sha>`, head `<head-sha>`
  Sensitive: no
  Failure shown: `<check, drive step or board comparison>` on the head shows `<what broke>`
  ```

  A `PASS` or `PASS+NOTES` has no `Failure shown:` line. It lists a defect
  that `main` already had on a line `Follow-up: <the defect and how it was seen>`.

  Write `Sensitive: yes` when the change touches a path in
  [`sensitive-paths`](#agent-effort), or affects sign-in, account data,
  migrations or release from outside those paths. Otherwise write
  `Sensitive: no`. This is the one place that defines the format. The required `verdict` job
  reads the newest comment from Anthony's account that mentions a verdict. It
  fails when there is none, when that comment lacks either line (a heading
  such as `## Verdict: PASS`, prose, or a verdict with no `Sensitive` line is
  unreadable), on `FAIL` (and says to post `PASS+NOTES` when the `FAIL` has
  no `Failure shown:` line), on a `PASS` or `PASS+NOTES` that has one, or when
  that verdict no longer covers the PR head. So every PR shows `verdict` red
  until a readable `PASS` or `PASS+NOTES` covers its head. Posting
  a fresh verdict reruns it. If that rerun does not start, run
  `gh run rerun <run-id> --failed`. After a rebase or retarget, run
  `node scripts/quality/verdict-patch.mjs check <verdict-base> <verdict-head>`.
  `carries` keeps the verdict. `docs-tests-only` keeps it, and the listed files
  still get a review. `re-verify` needs a new verdict. CI always reruns.

- **Rebase a stacked PR after its parent squash-merges with `--onto`.** Replay
  only the child's own commits with `git rebase --onto origin/main <old-parent-tip>`.
  A plain rebase replays the parent's commits, which `main` already holds as one
  squashed commit.

## Agent effort

- Start a session on the Mac mini (the `Mac mini` SSH connection) with `cwd`
  `/Users/anthony/Documents/apps/justgo` or a worktree inside it, never the
  home folder. Outside the repository, JustGO's `.claude/settings.json` does
  not load, so its hooks and compaction window are off.
- Subagents and helpers run at `medium` or `high` effort. Never use `low` or
  `max`. Anthony capped effort at `high` on 2026-11-07 to cut usage. `high` is
  the default, including for the sensitive areas below.
- Use `xhigh` only when Anthony asks for it on that task. When a task seems to
  need `xhigh`, say why in the conversation and wait for his choice. Never raise
  effort to `xhigh` on your own, including through pstack's step up for the
  hardest work.
- Re-verify a fix with a fresh verifier, not the one that found the problem,
  because a resumed verifier checks only its own findings. It re-reads the
  whole PR, not only the change since the last verdict.
- Verifiers run on Opus, except small PRs. The `PreToolUse` hook `.claude/hooks/verifier-model.mjs`
  sets the model of every verifier `Agent` call: one whose description starts
  with a form of Verify, Verifier, Re-verify or Re-check, such as Verifying,
  or whose prompt asks for a `Verifier verdict:` line in any case. It picks
  Sonnet when the brief names 1 to 4 JustGO PRs, as `PR #<n>`, a list such as
  `PRs #7, #8` or a PR URL, names no PR in another repository, has no
  `Sensitive: yes` line, mentions no other PR or issue number (`#<n>`,
  `owner/repo#<n>` or a GitHub link), every named PR is small by
  `sizeExclusion()` in `scripts/quality/verify-batch.mjs`, with the old path of
  each rename checked too. A sensitive file counts as small there only when its
  GitHub patch only rewords user-facing strings, so a one-sentence message fix
  in `managed-controller.ts` gets Sonnet and a missing patch keeps Opus. So keep other PR and issue numbers out of a small verifier's brief. It also picks Sonnet for a re-check (description starting with a form of Re-verify
  or Re-check) whose brief names exactly one PR, as `PR #<n>` or a JustGO PR
  URL, whose files on GitHub, with the old path of each rename, are all docs
  or tests by the `verdict-patch.mjs` rule, none on the sensitive list, and
  whose brief has no `Sensitive: yes` line. A PR with 3000 or more files gets
  Opus, because GitHub may not list them all. Anything else gets Opus. The hook sets the model only,
  so pass `effort: "high"` yourself. A hook that cannot run blocks the call.
- When Anthony raises usage limits or cost, offer `/pstack:setup-pstack`, which
  sets the model and effort for each pstack role.
- Start routine `Agent` helpers on Sonnet at `high` (`model: "sonnet"`) when
  pstack's per-role settings do not already cover them. This covers `Agent`
  calls only, never a session. Routine helpers are research, inventories,
  docs-only passes, lint and formatting fixes, and copy changes that only
  reword user-facing text, and that list is complete.
  Any other helper, or one you are unsure about, runs on Opus. Owners that
  change behavior stay on Opus. The verifier hook above decides each
  verifier's model, so this bullet never overrides it.
- `verifier-model.mjs` enforces that list. An `Agent` call that is not a verifier,
  trail review or audit keeps Sonnet only when its description starts with
  Research, Inventory, Docs pass, Docs-only, Lint fix, Format, Formatting
  fix or Copy change. A pstack role that `~/.claude/rules/pstack-models.md` puts on Sonnet
  keeps it when the description starts with the role name: How explorer, How
  explainer, Why investigator, Reflect, Hillclimb or Arena cross-judge. The
  hook rewrites any other non-Opus `model` to Opus.
- Agents never set a session's `model`. A session inherits its parent's model,
  and Anthony picks another one himself in the app. A saved `preset` can carry
  a model, so start a session with a preset only when Anthony names it.
- `verifier-model.mjs` also sets the model for decision-trail reviews and audits, so
  describe them that way. A description that starts with "Review" and then
  names the trail, such as "Review the P15-3 decision trail", or that starts
  with "Trail review", runs on Sonnet unless it mentions a verdict. A
  description that starts with "Audit", or with a task id such as `P15-4` and
  then "audit", runs on Sonnet. An audit runs on Opus instead when its brief
  says `Sensitive: yes` or names one PR that touches a sensitive path. With no
  single PR named, or when GitHub cannot be read, only `Sensitive: yes` keeps
  an audit on Opus, so write that line for any audit of sensitive work. Pass
  the effort yourself.
- Every turn rereads the whole context, so a long-lived session costs more per
  turn as it grows. `.claude/settings.json` sets `autoCompactWindow` to
  `233000`. Claude Code keeps about 33k of that window for output and a
  buffer, so it compacts a JustGO session at about 200k. Agents do not need to
  track their own context. A model with a smaller window keeps its own limit.
  `claude -p /autocompact` shows the window in force, and `get_usage` reports
  where auto-compact starts.
- A coordinator hands itself off to a fresh session at a milestone, on its own
  judgment, because Anthony runs several tasks at once and should not have to
  (Anthony, 2026-11-14). A session that runs for days pays to reread a large
  context on every turn and keeps compacting. A coordinator is a session that
  starts sessions or verifiers, merges PRs or tracks a phase. A milestone is a
  merged PR stack, a finished phase step, or a decision made with its work
  handed out. Hand off at the first milestone after the session has compacted
  once or its context, from `get_usage`, passes about 150k. Never hand off in
  the middle of a change, with uncommitted work, or while Anthony waits on an
  answer from this session. To hand off:
  1. Write a resume note of at most about 40 lines: the goal, what landed with
     PR links, open PRs and their verdict state, decisions and who made them,
     the sessions still running with their links, the next steps and the
     decision trail path.
  2. Start the new session with `start_session`, `context: "fresh"` and the
     note as its `background`, in this session's checkout. A Mac mini session
     keeps the `cwd` rule above. Never fork it, which copies the long context,
     and never set its `model`. When the app refuses the start, such as on a turn another
     session's message began, propose it as a card instead.
  3. Tell Anthony in one line with the new session's link, and then start no
     more work here. Reports from sessions this one started still arrive here,
     so pass each on to the new session with `SendMessage` until they stop.
- Keep multi-step browser work out of a long session. Each screenshot adds
  about 1,500 tokens that every later turn rereads. A coordinator reads pages
  with `get_page_text` or `read_page` and takes at most one or two screenshots
  for a quick check. A walkthrough of more steps, such as a provider dashboard,
  a secrets screen, a sign-in or anything Anthony must do at the screen, goes
  to its own short session started with `context: "fresh"`, on the agent's own
  judgment. Its brief gives the exact steps and the links Anthony needs, and
  asks for a short report back with no secret values. That session ends when
  the walkthrough does.
- A coordinator gives each UI builder one screen, or one flow that stays on one
  screen, never a whole phase of screens. Each drive and design-board comparison
  adds screenshots that the builder rereads on every later turn, so a builder
  with several screens compacts partway through and loses what it compared.
  Screens that share a component get the component first, in its own PR, and
  then one builder per screen.
- The sensitive areas are sign-in and identity, account data and
  deletion, database migrations, release and backup scripts, and privacy:
  secret storage, the code that carries account data or writing,
  diagnostics, outbound requests, and the legal pages and the code that
  shows them.
  [`scripts/quality/sensitive-paths.mjs`](scripts/quality/sensitive-paths.mjs)
  lists their paths, and the verifier hook reads that list.
- Only Claude models are available here. Where pstack asks for a reviewer, judge
  or verifier from a different model family, use a separate Claude agent and say
  so in its verdict.

## Temporary worktree cleanup

- The `sweep-worktrees` hook in the [rules list](#rules-and-what-enforces-them)
  removes idle, finished worktrees when a chat starts or ends in the main checkout.
  For the rest, such as worktrees with uncommitted work or outside
  `.claude/worktrees/`, clean up by hand with pstack's worktree-cleanup playbook
  (`poteto-mode/playbooks/worktree-cleanup.md`). A temporary task worktree may be
  retired once its work is verified on the PR branch that carries it, or on
  `main`. It need not wait for the PR to merge into `main`.
- Anthony authorizes removal of eligible temporary task worktrees once the
  playbook's checks pass and no uncommitted, untracked or ignored unique material
  or active use remains. This standing permission applies only to JustGO. It does
  not authorize branch deletion or removal of a worktree still in use. Merge and
  archive approvals remain separate.
