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
  then links its `node_modules` from the one shared pnpm store.
- pnpm passes the words after a script name straight to the script, so leave
  out the `--` that npm needed. `pnpm run build:legal --production` is right.
- Before you change Expo, React Native or native code, read the docs for the
  `expo` version in `apps/mobile/package.json` at
  `docs.expo.dev/versions/v<major>.0.0/`. Your training data may describe an older
  SDK. A native module or configuration change needs a new binary, and a
  JavaScript export does not prove native modules, Keychain behavior or device
  acceptance.
- To run one test file, pass `--runTestsByPath src/<path>.test.tsx` to the
  mobile `test` script, or `<path>` to the API and contracts scripts.

| Command                                       | Purpose                                                                                                                           |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter <workspace> run test`          | Workspace unit, component and contract tests. The API default skips database cases.                                               |
| `pnpm --filter <workspace> run typecheck`     | Focused TypeScript. Mobile regenerates its Expo route types first.                                                                |
| `pnpm run lint`                               | Repository lint and dependency-direction rules                                                                                    |
| `pnpm run test:architecture`                  | Tooling, boundary, fixture, legal-reader and quality regressions                                                                  |
| `pnpm run check`                              | Online Expo Doctor, contracts build, all typechecks, lint, format, architecture and workspace tests                               |
| `pnpm run db:local`                           | Prepare the isolated loopback PostgreSQL roles and database                                                                       |
| `pnpm run db:migrate`                         | Apply registered migrations through the migrator connection                                                                       |
| `pnpm run test:db`                            | Real database services and policies, plus the migration rehearsal                                                                 |
| `pnpm --filter @justgo/api run test:db:file`  | One database test file, `tests/<area>/<file>.integration.test.ts`, optional `-t '<name>'`. Run `db:local` and `db:migrate` first. |
| `pnpm run test:journey`                       | Saved Playwright journeys against the real app, the fixture API and the disposable database                                       |
| `pnpm run test:coverage`                      | Optional report with no threshold. It includes the database suites. Output goes to ignored `coverage/`.                           |
| `pnpm --filter @justgo/mobile run export:web` | Cold web export. `export:ios` is the iOS one.                                                                                     |
| `pnpm run test:exported-web`                  | Smoke the existing web export with no API or database traffic                                                                     |
| `pnpm run build:legal`                        | Build the legal pages and check them in the browser pane. `--production` refuses unapproved source or date metadata.              |

### Choosing checks

Classify the behavior and boundary that changed, not the directory.
`node scripts/quality/pick-checks.mjs` reads the branch's changed files
(committed since `origin/main`, plus uncommitted and untracked) and prints
the commands this table asks for. It runs nothing. Treat its list as the
least to run, and add what the behavior needs.

| Change                                       | Checks                                                                                                                                                             |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Documentation only                           | Changed-file formatting and `node --test scripts/quality/doc-links.test.mjs`. No app tests, builds or UI checks.                                                   |
| Contained code change                        | Focused tests for the change and its consumers, affected typechecks, `pnpm run lint`, formatting, affected journeys, and `verify-justgo` for a user-facing change. |
| Contracts, tsconfig, ESLint or `e2e/support` | Also `pnpm run build:contracts && pnpm run typecheck` from the root, which covers every workspace and the journeys.                                                |
| API, shared protocol or data                 | Also `pnpm run test:db` on loopback `justgo_test`, with ownership, replay, failure and migration cases. A mobile UI or navigation change alone does not need it.   |
| Dependencies, Expo or native                 | Full `pnpm run check` with its online Expo Doctor, plus the native build and device acceptance the change affects.                                                 |
| Release build                                | Full `pnpm run check`, the saved journeys and exports, `test:db`, and the open hosted, staging and physical-device gates.                                          |

Before pushing, run the checks for the touched paths on the committed head. CI
runs the full set on every pull request that changes more than Markdown and
agent tooling (`ci-changes.mjs` decides). Live Expo Doctor and the API
dependency audit run in the `dependencies` job only when a PR changes
dependencies, mobile root config, plugins or native code, and daily on `main`
in `dependency-health.yml`. A local pass does not prove a hosted pass, so read
each stacked branch's own CI run. Expand the local checks for a concrete
failure or an explicit owner request, and state the trigger.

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
- A UI change Anthony asks for while he checks the app on his phone goes to his
  phone first. A UI change here is anything he sees or feels on the phone,
  including motion and haptics. API, data, docs and tooling changes never go to
  his phone. Build on your own branch, cut from `origin/main` or from the open
  PR branch the fix belongs to, never from preview. Run the mobile typecheck and
  the tests beside the changed files, and commit locally. Then copy the commit
  into the Mac mini's `preview-8081` worktree (branch `preview/8081`), whose
  Metro serves his dev build on port 8081, with
  `node scripts/quality/preview.mjs pick <commit>` and without restarting that
  Metro. It refuses a commit whose branch carries preview or merged work that
  no open PR has, and then lists every preview commit that no PR or `main`
  carries. Never work, push or open a PR in `preview-8081`, never start a
  second port for him, and revert your commit there when it is dropped. Each
  listed commit you made goes into its PR or gets reverted on preview before
  your task ends. Before you tell him to reload,
  fetch the iOS bundle from port 8081 and find a string your change adds, so you
  know Metro serves it. Push, open the PR, run a Simulator or browser drive and
  start a verifier only after he says go. Lint and formatting run before that
  push, as [Choosing checks](#choosing-checks) asks, and CI runs the full
  suites.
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
  `docs/legal/`, as `git diff --stat <saved-head> <head>` shows. A builder may
  save with `--by builder`, but its screenshots are never reused.
- Keep the Playwright journeys, the web adapters and the fixture safeguards until a
  native drive proves the same app, API and database cases and passes hosted CI.
- When behavior depends on storage, transport, time or randomness, control it
  through the existing seam, such as the vault, `fetch`, AppState or a clock.
  Add a small interface only where no seam exists.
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
  the file formats.
- No doc owns clock coordination.
  `apps/mobile/src/app-support/providers/activity-runtime.ts` rolls the journal
  day at minute boundaries and local midnight through the injected
  `JournalClock`. The app makes no access check while JustGO is free, so
  nothing on the phone applies a server clock offset.
- The workspace manifests, `.nvmrc` and the lockfile own the stack and its
  versions, and `scripts/quality/ci-workflow.test.mjs` owns the CI shape.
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
  only seems minor or hard to reach. A later `bug` row replaces an earlier one
  that names the same issue or evidence. The latest row for each bug needs a
  label, a fixing PR or a skip reason before the run ends.
- Agents in interactive sessions fix `agent-fix` issues. The nightly cloud
  routine has been paused since 2026-11-10, so filing an issue does not queue a
  fix. [Nightly agent-fix](docs/operations/NIGHTLY_AGENT_FIX.md) owns its status,
  setup and trial limits.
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
fails CI, a hook denies the tool call, and branch protection blocks the merge. A
written rule is a judgment call that no check catches. When an agent repeats a
mistake, run `/pstack:correct`. It fixes the mistake at the highest level that
works and updates this list.

- Workspaces and mobile folders import each other only in the allowed directions, including through re-exports, `import()` and `require()`. The lint error names the broken direction.
  - Enforced by (lint): `justgo/import-boundaries`, defined in `import-boundaries.mjs`
- Import contracts through `@justgo/contracts`, not a subpath. The API's `@justgo/contracts/openapi` import is the one exception.
  - Enforced by (lint): `justgo/import-boundaries`
- Features import only the public data modules (the local progress functions and the backup formats) and only the `AccountRepository` and `DeckPreferences` types, not storage, sync or cloud internals. Provider modules and the modules `AppProvider` imports never import `AppProvider`. Shared subscriptions such as `activity-hooks.ts` and `ProgressRefresh` take the runtime as an argument and read no React context. Each lint error names the fix.
  - Enforced by (lint, written): `justgo/import-boundaries`. It finds the modules `AppProvider` composes from `AppProvider.tsx`, so renaming that file turns the cycle check off.
- No `justgo` schema, table, column or routine grants anything to `anon`, `authenticated`, `PUBLIC` or any role but its owner and `justgo_runtime`. Every `justgo` table forces RLS. The Auth-session helper is the only `SECURITY DEFINER` routine, and no view runs with definer rights. The helper stays `STABLE` and returns one boolean.
  - Enforced by (test): The private-schema sweep in `managed-session-check.integration.test.ts` (`pnpm run test:db`). Gate #212 covers hosted catalogs.
- TypeScript is strict.
  - Enforced by (type): `strict` in `tsconfig.base.json` and `tsconfig.json`
- No update lowers an account's `data_epoch` or changes its id, so a stale device cannot re-upload data that delete-all removed.
  - Enforced by (database, test): The `data_epoch_never_decreases` and `users_id_immutable` triggers, with cases in `sync.integration.test.ts`
- Await each promise or handle its failure. Use `void` only for background work whose failure is already handled.
  - Enforced by (lint): `@typescript-eslint/no-floating-promises`, `no-misused-promises` and `await-thenable`
- API code reaches another service only through `outboundFetch()`. It keeps redirects manual, so a secret or bearer never follows a `Location`. Workers rejects `redirect: 'error'` before sending, so `manual` is the only mode that is safe on every runtime. It fails a 3xx as `UNAVAILABLE` without reading its body.
  - Enforced by (lint, test): `no-restricted-globals` and `no-restricted-imports` in `apps/api/src`, `outbound-fetch.test.ts` and the `test:edge` smoke
- Auth verification runs before the owner transaction opens. Auth deletion, diagnostics delivery and any other provider I/O run only after it returns. An `outboundFetch()` call inside any `IdentityService` transaction, or inside one nested in it, fails before anything is sent, and work deferred from inside one may send once the outermost transaction commits or rolls back.
  - Enforced by (architecture, test): `IdentityService` opens every transaction through `ownerTransactions()` in `owner-transaction.ts`, and `outboundFetch()` refuses to send while one is open. Tests: `owner-transaction.test.ts` and `owner-transaction-io.integration.test.ts`.
- Switches are exhaustive, code throws only `Error` values, and type assertions and union members are necessary.
  - Enforced by (lint): `@typescript-eslint/switch-exhaustiveness-check`, `only-throw-error`, `no-unnecessary-type-assertion` and `no-redundant-type-constituents`
- Stored identity digests stay lowercase-hex SHA-256 of the raw secret or code. A new algorithm, encoding, case or input form locks out legacy installations and stops revoked-proof tombstones and deletion receipts from matching.
  - Enforced by (test): Known-answer tests in `identity.test.ts` and `cleanup.test.ts`
- Never restore an older transfer API against the schema from migration `0003_transfer_verification`, which erased plaintext transfer verification. Transfers store only a keyed verifier, and inspection never returns it.
  - Enforced by (database, test): The `transfers_verification_hmac` CHECK and `identity.credentials.integration.test.ts`
- Scripts read changed paths and patch ids only through `changedPaths()`, `patchIdOf()` and `patchIdsOf()`, which always use `-z --no-renames` and `--verbatim`.
  - Enforced by (architecture, lint): `git.mjs` and a `no-restricted-syntax` entry for `*.mjs`
- API source (`apps/api/src`) sets RLS context only by calling `setTransactionContext()`, which is always transaction-local. Only identity services, the guest catalog and three billing modules import it: the verifier (`apps/api/src/billing/verify.ts`) after Apple verifies the purchase, and the webhook and repair (`webhook.ts`, `repair.ts`) after the Svix signature or Apple's answer verifies, with a static import, and none re-export, bind or pass it on. Never write `app.*` settings with `SET`, `set_config` or a `-c` connection option.
  - Enforced by (lint, test): `justgo/rls-context` and `justgo/import-boundaries`, and `database.integration.test.ts`
- An owner transaction queries only through the `tx` its callback receives, never `IdentityService.db`, a pool or another identity transaction such as `rateLimit()`. Only the verified bearer names the owner, never a request field. Managed exchange, managed session requests and existing-proof recovery take no advisory lock, and recovery creates no missing credential. Recovery re-reads its credential under the owner row lock, so a revocation that commits first wins.
  - Enforced by (lint, test): `no-restricted-syntax` in `apps/api/src`, `openapi.test.ts`, `managed-exchange.integration.test.ts` and `identity.credentials.integration.test.ts`
- Logout revokes the JustGO app session, any provider-switch proof and any guest session proof before the provider SDK signs out. A failed revocation keeps logout pending and retries it, and the provider stays signed in until then.
  - Enforced by (test): The logout-order cases in `managed-controller.test.ts`
- API code never reads, stores or matches an email, so accounts are never found or merged by email. Only the verified Auth subject, through `managed_auth_accounts`, names an owner.
  - Enforced by (lint, test): `no-restricted-syntax` in `apps/api/src`, which flags any name or text containing `email`, and `data-sync.test.ts`
- With `BILLING_ENABLED` on, a Supabase anonymous user with no identity signs in as a guest account, and with it off the verifier refuses one. A guest bearer reaches only `/v1/access`, `/v1/challenges`, `POST /v1/billing/verifications`, the `/v1/auth/session` and `/v1/auth/logout` routes and `DELETE /v1/account`. Every other bearer route answers 403 `SIGN_IN_REQUIRED` before it queries, through the `guests` option of `IdentityService.withSession()`, the one place that refuses. A new owner route passes `guests: true` only for a product reason. A guest flag only ends. A subscription always has an owner and moves only away from a guest account, in verification, to the caller, and an `appAccountToken` that names any account but the caller or a guest answers 409.
  - Enforced by (database, test): The triggers in `0030_guest_accounts.sql`, `managed-verifier.test.ts`, the guest cases in `openapi.test.ts`, and `pnpm run test:db`
- Mobile tests await async Testing Library queries and utilities.
  - Enforced by (lint): `testing-library/await-async-queries`, `await-async-utils`, `no-await-sync-queries` and `no-promise-in-fire-event`
- Native SQLite journal files run in WAL mode. Web IndexedDB writes both journal stores in one `readwrite` transaction with `{ durability: 'strict' }`, so a committed save survives power loss.
  - Enforced by (test): `storage.test.ts` and `storage.web.test.ts`
- React can restart an effect and keep the state-owned runtime. Cleanup parks activity and client work without erasing recoverable input, and foregrounding reconnects the current runtime.
  - Enforced by (test, written): `activity-runtime.test.ts`, `AppProvider.lifecycle.test.tsx` and `AppProvider.test.tsx`. A missed foreground reconnect after a restart is a review call (#342).
- Native full-screen content uses safe areas measured above the stack on the first frame and never adds the same inset twice. Web uses the root measurements with the inner inset edges off, and Android keeps dialog-owned measurement because its window bounds can exclude system bars. `DayEntryList` keeps zero trailing padding, so the last row meets the viewport and the bottom safe area stays outside the list.
  - Enforced by (test): `ChallengeScreen.test.tsx` and `DayEntryList.test.tsx`
- The route tree matches the root stack.
  - Enforced by (test): `routes.test.mjs`
- The Motion, Haptics and Appearance providers render only in the root layout, above `AppProvider`, because these preferences belong to the installation, not to an account. Navigation keeps protected history private. The root keeps its explicit `access` anchor, the `access` gate stays first and unguarded, an unknown link's Go home enters `/access`, the challenge routes share a group with no nested layout, and every `app/account/` route but `sign-in` only redirects to `/recovery`.
  - Enforced by (test, lint): `routes.test.mjs`, `AccountToolRedirects.test.tsx`, `NavigationRoutes.test.tsx`, `RouteFallbacks.test.tsx` and `no-restricted-syntax` in `apps/mobile`
- Applied migrations stay immutable. `apps/api/tests/db/fixtures/applied-migration-hashes.json` lists every `apps/api/drizzle/meta/_journal.json` entry in order. An entry sits under `unapplied` until a hosted database runs it, then under `applied` with its SHA-256 and journal `when`.
  - Enforced by (test, written): `migration-metadata.test.ts`, and `staging-release-guard.ts` at deploy
- New code goes with the owner of its responsibility.
  - Enforced by (written): [Placement and move rules](#placement-and-move-rules)
- Do not disable a lint rule inline, weaken the lint config, silence an unexpected warning or remove an assertion to make a check pass.
  - Enforced by (test, written): `lint-rules.test.mjs` and `import-boundaries.test.mjs` fail when a rule they cover is turned off. Inline suppressions are caught only in review.
- Local links and `.md` file mentions in tracked Markdown, backticked or plain, point at files that exist. A line that says "git history" may name a deleted file, and a line marked "(planned)" may name a file the plan will create.
  - Enforced by (test): `doc-links.test.mjs`
- CI keeps its job shape, SHA pins and prerequisites, and no job relies on ignored `.env` files.
  - Enforced by (test, CI): `ci-workflow.test.mjs` and actionlint in the CI `static` job
- Each external action's SHA pin is followed by its release version, as in `# v7.0.1`. Expo Doctor runs live in `pnpm run check`, the CI `dependencies` job and the daily `dependency-health.yml`, so no offline mode, skipped check or exclusion hides a metadata finding.
  - Enforced by (test): `ci-workflow.test.mjs` and the doctor cases in `mobile-verification.test.mjs`
- Deletion receipts, subject tombstones, deleted IDs and revoked proof digests survive the identity purge and a restore. Every schema table, and every column of a ledger table, is either replayed by the recovery ledger or listed as dump-only in `scripts/backups/snapshot.mjs`.
  - Enforced by (test): `ledger-coverage.test.mjs` and `recovery-ledger.integration.test.ts`
- Tests, journeys and drives use only loopback `justgo_test` and synthetic fixtures. No fixture request reaches a hosted API.
  - Enforced by (architecture, test): The guards in `local-test-database.ts`, `environment.ts` and `fixtures.ts`, with their tests
- A download reads every completion and version page against one data epoch, asking for each page with the previous page's cursor. It fails on a changed epoch, a repeated cursor or more than 50,000 records across both kinds, and then writes nothing locally and uploads nothing.
  - Enforced by (test): The download cases in `coordinator.test.ts`
- One delete-all intent resets the server at most once, removes everything the server held when the intent was saved, and finishes on a crash-free retry. This holds when an ordinary sync, such as the one guest adoption runs, happens between attempts of a pending intent.
  - Enforced by (test): `coordinator-deletion.model.test.ts`. [`verify-delete-all-retry`](.claude/skills/verify-delete-all-retry/SKILL.md) owns its bounds and upkeep.
- Deck and venue preferences stay on the phone. When the phone's collection moves into the account that signs in, its deck moves with it. Completion uploads, journal sync, iCloud records and the data export carry none of them, so the server never holds a deck to download.
  - Enforced by (test): The deck cases in `coordinator.test.ts`, `icloud-coordinator.test.ts`, `data-export.test.ts`, `activity-runtime.managed.test.ts` and `deck-continuity.spec.ts`
- Data actions wait for the user and history on the phone is kept. Import needs no sign-in and adds any valid backup to the phone's current collection. Returning from the sign-in that delete-all asks for never deletes, imports or opens a picker by itself. Leaving for Files keeps a pending pick's guest or account owner. No data mode prunes earlier-day history.
  - Enforced by (type, test): `DataMode` in `model.ts` allows only `local` and `cloud`. Tests: `SettingsDataScreen.test.tsx` and `local-collections.test.ts`.
- Delete-all keeps the account signed in on its other devices and keeps its access grant, today free access for everyone and with `BILLING_ENABLED` on a saved Apple subscription, for both `/v1/access` and uploads. In managed mode the API still renews legacy sessions and replays a renewal or a pending legacy deletion under its original proof.
  - Enforced by (test): Cases in `sync.integration.test.ts`
- The API still defaults to its legacy identity mode. Managed mode refuses exactly the legacy key, code, device and transfer administration routes and new bootstrap or transfer sessions, and keeps `GET /v1/sessions/current`, `POST /v1/sessions` and `DELETE /v1/account`. Mobile has no legacy data mode since #293, but it keeps finishing a saved legacy deletion, renewing the exact legacy proof, reusing a frozen exchange proof, honoring linked-owner markers and reading the legacy secure vault.
  - Enforced by (test): `routing.test.ts`, `build-app.test.ts`, `sync.integration.test.ts`, and on mobile `managed-controller.test.ts`, `legacy-link-proof.test.ts`, `vault.test.ts` and `AppProvider.token-canary.test.tsx`
- Guest and account collection adoption, iCloud adoption, backups and imports never copy admission metadata. iCloud consent belongs to one route visit, one collection and one Apple account through the final preference write.
  - Enforced by (test): `activity-runtime.managed.test.ts` and `SettingsICloudRow.test.tsx`
- The legal reader records no agreement, and no route rebuilds a completion from its URL. Success and Reflection show only the local record their `attemptId` names.
  - Enforced by (test): `AcceptanceScreen.test.tsx`, `NavigationRoutes.test.tsx` and `SuccessScreen.test.tsx`
- Each screen copy the Privacy Policy promises stays on that screen. Today that is the cloud-sync explanation before Apple or Google sign-in, on the provider sign-in screen, which onboarding's JG 4 Welcome opens. With `EXPO_PUBLIC_ONBOARDING_ENABLED` off, the old Welcome still signs in and shows it too.
  - Enforced by (test): `policy-copy.test.mjs`, which lists each promising clause with its screens, so a new clause goes there. Render cases in `ProviderSignInScreen.test.tsx`, and in `WelcomeScreen.test.tsx` for the old Welcome, whose wording `policy-copy.test.mjs` no longer pins.
- Every sign-in brings the phone's current collection, guest or another account's, into the account that signed in (#492). The adoption copies the source only after its accepted completions and reflections save and every stopped source or target sync settles. A completion still saving reaches the account, and its caller sees success. A reflection that fails to save fails the adoption and keeps the source for a retry. An accepted sync clear, including the source account's own delete-all from another device, delays the copy. An interrupted copy stays bound to the owner it started with, and the source is erased only after the copy saves. An account source keeps its iCloud records under its own account.
  - Enforced by (test): `activity-runtime.managed.test.ts` and `managed-controller.test.ts`
- A runtime built before hydration finishes reads the current snapshot when it connects, just before or just after it subscribes. Hydration or accepted input that lands between construction and connection still reaches it. Today that covers the app runtime from `createAppRuntime()`, which connects identity to the activity runtime and client, the reflection controller, the `useAccountDeletionDialog` focus effect and `ChallengeController.changeAccount()`.
  - Enforced by (test, written): Connect cases in `AppProvider.test.tsx`, `controller.test.ts`, `DeleteAccountScreen.test.tsx` and `features/challenges`. A new runtime with this lifecycle needs its own case.
- Prove a user-facing change on the running app. Interactive checks use the built-in browser pane, not an outside Chrome window. A screen that a design board draws is compared with the board side by side in each theme, and every difference is fixed before the task ends.
  - Enforced by (skill): [`verify-justgo`](.claude/skills/verify-justgo/SKILL.md)
- Use current Expo and library APIs.
  - Enforced by (lint, type, CI): `@typescript-eslint/no-deprecated`, `pnpm run typecheck` and Expo Doctor. `eslint-suppressions.json` lists the older deprecated calls, and lint fails on a new call or a stale entry.
- Diagnostics carry no private text.
  - Enforced by (test, written): `event.test.ts`. [Security and privacy](#security-and-privacy) covers the rest.
- Identity, writing, recovery and deletion never depend on diagnostics delivery. An error reaches the route fallback, which reports it, and a reporting failure never replaces the original error or blocks the work.
  - Enforced by (lint, test): `justgo/import-boundaries`, `reporter.test.ts` and `transport.test.ts`
- Session tokens, Supabase refresh tokens, the Apple ID token and nonce, and legacy credential secrets never reach AsyncStorage, the journal, exports or diagnostics.
  - Enforced by (test): `AppProvider.token-canary.test.tsx`
- Requests never carry a bearer secret in a path, query or cookie, and responses never carry a new one. Bearer auth uses the security scheme, so no operation declares an `Authorization` or `Cookie` header. The account deletion receipt's credential digests are the one secret-shaped response field.
  - Enforced by (test): `openapi.test.ts`
- Each operation in both generated OpenAPI documents lists the 400, 413, 415 and 503 its route can return, with their error codes, and the route returns nothing it does not list for invalid input, an oversized or non-JSON body, or a failing dependency. Invalid requests keep their 4xx status, and transient service failures return 503 `UNAVAILABLE`.
  - Enforced by (test): `openapi.test.ts`. `operation()` and `withParameters()` in `openapi.ts` add the 400 and 503.
- Managed sessions are stored only through `createAuthStorage()`, in their own `WHEN_UNLOCKED_THIS_DEVICE_ONLY` keychain service. Secrets are 32 bytes from `getRandomValues` through `randomSecretHex()`, never `getRandomBytes`.
  - Enforced by (test, lint): `auth-storage.test.ts`, `random-secret.test.ts`, `justgo/import-boundaries` and the lint bans on `expo-crypto` random functions and the global `crypto`
- Mobile loads `@sentry/*` packages only in its four diagnostics modules, because a new Sentry API needs a privacy review, and Supabase only in `managed-auth.ts`, so application data goes through the API. Mobile code adds no `SafeAreaProvider`, no Zustand `persist` middleware, and no `FlatList` or other virtualized list beside `DayEntryList`.
  - Enforced by (lint, test): `justgo/import-boundaries`, the list bans in `eslint.config.mjs`, and `with-sentry-privacy.test.ts` for native Sentry calls
- Product analytics and tracking stay uninstalled. No workspace declares, resolves or loads an analytics or tracking SDK until Phase 17 reviews the real permission and collection design. Superwall is the one exception, which the [Phase 16 plan](docs/implementation-plan/phase-16-billing.md) (P16-7 and Appendix C) sets: a billing SDK at `superwallOnly` tracking, whose paywall and purchase events go only to Superwall, as [Billing and Superwall](docs/legal/DATA_INVENTORY.md#billing-and-superwall) records.
  - Enforced by (test, lint): `analytics-packages.mjs` holds the one list of these packages, checked by `analytics-packages.test.mjs` and `justgo/import-boundaries`. `superwall.test.ts` pins `superwallOnly`.
- Mobile query keys come from `accountKey()`, so one account's cached data never serves another. Mobile code never calls `import()`, so opening saved data never waits on a development split-bundle request. Features and routes never clear or replace local data themselves. Only `ActivityRuntime.deleteAllData()` and `importData()` do.
  - Enforced by (lint): `no-restricted-syntax` in `apps/mobile`
- Screens stay accessible.
  - Enforced by (test, written): Role and accessible-name queries in tests, journeys and drives. [Accessibility](#accessibility) covers the rest.
- A bug found outside the task is filed with `bug` and one of `agent-fix`, `needs-decision` or `blocked`. Each known-bug test (Jest `.failing` or Vitest `.fails`) names its issue as `#NNN` or the issue URL. A decision trail records each filed bug in a `bug` row.
  - Enforced by (test, written): `known-bugs.test.mjs`
- Long or step-away runs keep a decision trail at `.local/decision-trails/<run>.tsv` and end with an audit and a separate review in `<run>.review.md`. A run writes only to its own trail and records other sessions' events there, never into another session's trail.
  - Enforced by (written): Nothing.
- Hand work to another session with a brief that names the goal and points at the PRs and the decision trail (pstack's session-pickup playbook). Pause with pstack's pause-safely playbook: a `wip:` commit and a short resume note that points at the trail. A long coordinator hands itself off to a fresh session at a milestone, and multi-step browser walkthroughs run in their own short session, without waiting for Anthony to ask, as [Agent effort](#agent-effort) says. A manager session at 150k context starts no more agents but verifiers, a builder session keeps starting agents and relies on auto-compaction, and a subagent at 170k stops and returns a hand-over note.
  - Enforced by (hook, test, written): `context-handoff.mjs`, with cases in `context-handoff-hook.test.mjs`. It counts a main session as a manager once its transcript shows a `start_session` that is not an `own_initiative` card, or a `merge:pr` run without `--auto` or `--disable-auto`. It allows the call when it cannot read the transcript. Choosing the milestone and the resume note are judgment calls.
- Verifiers run on Opus. A verifier whose PRs are all small by the `verify-batch.mjs` rule, where a sensitive file whose patch only rewords user-facing strings in mobile TypeScript does not count as sensitive, and a re-check of one named, docs- or tests-only, non-sensitive PR, run on Sonnet. Decision-trail reviews and non-sensitive audits run on Sonnet. Any other `Agent` helper keeps Sonnet only when its description starts with a routine kind (Research, Inventory, Docs pass, Docs-only, Lint fix, Format, Formatting fix, Copy change) or a pstack Sonnet role name, and other non-Opus models are rewritten to Opus. A hook failure blocks the call.
  - Enforced by (hook, test): The `PreToolUse` hook `verifier-model.mjs`, with `copy-only.mjs` for copy-only patches
- Agents never set the `model` of a session they start. A session inherits its parent's model, and Anthony picks another one himself. A saved `preset` can carry a model, so start a session with a preset only when Anthony names it. A session on the Mac mini (the `Mac mini` SSH connection) starts inside its JustGO checkout, `/Users/anthony/Documents/apps/justgo` or a worktree in it, never the home folder, so JustGO's settings, hooks and compaction window load.
  - Enforced by (written): Nothing.
- A session started in the main checkout runs the current hooks and settings. On `main` with no tracked changes, the checkout fast-forwards to `origin/main` at session start and before each `Agent` call or Bash `git worktree add`, and asks for a restart when the update changed `.claude/` or the root agent instructions. It never resets, stashes or touches untracked files, never blocks a session or a tool call, and leaves linked worktrees alone.
  - Enforced by (hook, test): The `SessionStart` and `PreToolUse` hook `sync-main.mjs`
- Agents never change the git stash. Every worktree shares one stash, so one agent's `pop` can apply another agent's changes. Set work aside with a `wip:` commit on your own branch and undo it with `git reset --soft HEAD~1`. `git stash list` and `git stash show` stay allowed.
  - Enforced by (hook, test): The `PreToolUse` hook `no-git-stash.mjs`. A stash run through a script, an alias or `eval` is caught only in review.
- Agents stage the files they changed by name, never everything in the folder. Sessions can share a folder, so `git add -A`, `git add --all` and `git add .` can stage another session's work or a stray file. Run `git status --short` first. A folder you own and `git add -u` for tracked files stay allowed. No tracked file is empty: a zero-byte file is a stray placeholder or a redirect that wrote nothing, so give a file that must exist a line saying why.
  - Enforced by (hook, test): The `PreToolUse` hook `stage-by-name.mjs` and `empty-files.test.mjs`
- Work reaches the phone's `preview/8081` only through `node scripts/quality/preview.mjs pick <commit>`, from a branch cut from `origin/main` or from an open PR branch. A fix branch cut from preview carried preview-only work, so it could not land as its own PR, and five day-sheet fixes lived only on the phone (2026-11-26). `preview.mjs sync` merges `origin/main` into preview, and `preview.mjs orphans` lists preview commits that no PR or `main` carries.
  - Enforced by (hook, test, written): The `PreToolUse` hook `preview-pick.mjs` denies raw cherry-picks, merges, rebases, pulls and patches into preview and a new branch started from it, and `preview.mjs` refuses a commit on preview or merged work that no open PR carries. Tests: `preview.test.mjs` and `preview-pick-hook.test.mjs`. Carrying or reverting each orphan you made is a review call.
- Every wait has a deadline. Wait for a condition with `node scripts/quality/wait-for.mjs --timeout <20m> --every <60s> -- '<check>'`, which exits 0 once the check succeeds and 124 at the deadline (at most 2 hours), not a hand-written `until` or `while` loop that sleeps. Such a loop runs forever when its check never comes true and outlives the session that started it in the background. A `for` loop with a fixed count, a `while read` loop over its input and a Monitor command, which Monitor kills at its own timeout, stay allowed. For a PR or CI wait, first use the app's PR notifications (the `ccd_pr` monitor or Auto-fix) or pstack's PR watcher, `skills/poteto-mode/scripts/watch-pr/watch-pr`, as its babysit playbook runs it. Run one watcher per PR and add no second sleep loop. Use `wait-for.mjs` only when neither fits. Frequent automated requests can get Anthony's GitHub account flagged, as happened on 2026-11-28, so a `wait-for.mjs` check that calls `gh` or `api.github.com` behaves like the watcher: it waits at least 60 seconds between tries, doubles the wait up to 5 minutes after a retryable GitHub error (a 5xx, a rate limit or a dropped connection), resets after any other try, and stops with exit 75 after 5 such errors in a row. A check that is only not ready yet is not an error.
  - Enforced by (hook, test): The `PreToolUse` hook `bounded-waits.mjs`, and `wait-for.mjs`, which refuses an `--every` under 60s for a GitHub check, defaults one to 60s and backs off on GitHub errors, with cases in `bounded-waits.test.mjs`. A loop inside a script or a heredoc is caught only in review.
- One retry, then stop. After a failed CI job, merge or push, an agent retries at most once: one `gh run rerun <run-id> --failed`, or one re-arm with `merge:pr --auto`. It never closes and reopens a PR to restart CI. After that it stops and reports the failure to Anthony. Each retry is automated GitHub activity, and repeated retries rarely fix what the first did not.
  - Enforced by (hook, test, written): The `PreToolUse` hook `one-retry.mjs` denies `gh pr reopen` and a second `gh run rerun` of a run the session's transcript already reran, with cases in `one-retry-hook.test.mjs`. A retried push or merge, a second re-arm, and a rerun through a script, an alias or the web are caught only in review.
- When a chat starts or ends in the main checkout, a detached process removes each worktree under `.claude/worktrees/` that nobody needs: unlocked and clean, with no unique ignored files outside `.local/`, its HEAD on a remote branch or its PR merged or closed, no open PR, no process inside and no file outside `node_modules` changed for 2 hours. It keeps the HEAD under `refs/archive/worktrees/<name>` and copies `.local/` to `.local/archived-worktrees/<name>/` first. When GitHub cannot be read, it keeps everything. It never forces a removal, never deletes a branch, and logs each removal to `.local/worktree-sweep.log`.
  - Enforced by (hook, test): The `SessionStart` and `SessionEnd` hooks start `.claude/hooks/sweep-worktrees.mjs --detach`. `--dry-run` lists what it would remove.
- Changes reach `main` only through a PR that passes `checks`, `description` and `verdict`.
  - Enforced by (GitHub): Branch protection on `main`, which also binds admins and blocks force-pushes and branch deletion
- Agents merge only through `pnpm run merge:pr <n> --head <sha> [--auto]`. A PR that targets a branch other than `main` is refused until its parent merges. PRs that share a file merge one at a time: auto-merge armed first, then the earliest PASS verdict, then the lowest number. The script refuses a merge that would newly conflict an open PR earlier in that order, and first merges the latest `main` into a branch that is behind; only a direct merge waits for its checks. `node scripts/quality/merge-order.mjs` plans the order.
  - Enforced by (test, written): `merge-pr.mjs`. A raw merge outside the script is caught only in review.
- After a `PASS`, agents push nothing more to that PR but docs, tests and merges from `main`. A push that cannot wait disarms auto-merge first.
  - Enforced by (CI, written): The required `verdict` job and the head pin in `merge:pr`
- Review rounds end, and shown defects get fixed. A `FAIL` must show a defect on a `Failure shown:` line: a check that broke on the head, a bug reproduced on the head, or a difference from the design board the change implements. Anything else is a note and the verdict is `PASS+NOTES`. A `PASS` or `PASS+NOTES` shows no defect, and a defect `main` already had goes on a `Follow-up:` line that the owner fixes in a follow-up PR. No verifier starts on an open PR whose `PASS` or `PASS+NOTES` still covers its head, or that already has 3 `FAIL` verdicts that show a failure. Anthony can ask for another round.
  - Enforced by (CI, test, written): `verdict-status.mjs` in the required `verdict` job, and the brief from `scripts/quality/verify-batch.mjs --brief`
- Small non-sensitive PRs share one Sonnet verifier, at most 4 PRs a batch, with a verdict comment on each PR.
  - Enforced by (test, written): `verify-batch.mjs` lists the batches.
- Agents follow the [effort](#agent-effort) and [merge](#git-and-autonomy) rules.
  - Enforced by (written): Nothing beyond the verdict check. Agents act through Anthony's GitHub account and a PR needs no approval, so review catches a break.
- The newest verdict covers the PR head. A commit pushed after it needs a fresh verdict, unless every file it changes is review-only in `verdict-patch.mjs` (Markdown, tests, `eslint.config.mjs` and Prettier config). Review-only files still get a review.
  - Enforced by (CI, test): The required `verdict` job, which runs `verdict-status.mjs` and reruns when Anthony's account posts or edits a verdict
- A PR description has the pstack sections in order: `## Why`, `## What changed` (optional), `## Scope`, `## Tradeoffs` (optional), `## Blast Radius` (optional), `## Verification`. A bad description fails only `description`.
  - Enforced by (CI, test): `descriptionProblems()` in `pr-description.mjs`, run by the required `description` job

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
- **Never push to `main`.**
- **Read the current main.** Claude Code runs the hooks and skills from the main
  checkout, and changed settings or root agent instructions load only after a
  restart. When the main checkout is on another branch or has tracked changes,
  read repo facts with `git show origin/main:<path>` or
  `git grep <pattern> origin/main`. When a hook or gate fires on state your
  session does not own, check `git fetch -q && git rev-list --count HEAD..origin/main`
  in the main checkout first.
- **Merge only what is verified.** An agent may merge a PR once CI is green and
  an independent verdict from an agent that did not write it covers the current
  head. Green CI alone is not a verdict. Land stacks bottom-up, one PR at a time,
  and stop at the first PR without a verdict (pstack's Shipping playbook). Pin
  every merge, direct or `--auto`, to the head a verdict covers with
  `pnpm run merge:pr <n> --head <head-sha>`. When it stops on `re-verify`, a
  fresh verifier reviews the new head.
- **One verifier per PR, sensitive or not.** At the code-ready head, one
  verifier that did not write the PR proves the behavior and posts the verdict,
  in place of the full swarm in step 4 of pstack's `autopilot-full` playbook.
  Run a swarm or `/pstack:interrogate` only when Anthony asks for one on that
  PR. The verifier reads the PR's CI for the full suites, waiting if it has not
  finished, and does not rerun them. It runs focused tests, drives a
  user-facing change with `verify-justgo`, and probes only what the change
  touches, with no fuzzer or broad sweep unless a concrete failure needs one.
  A probe that runs generated shell text uses stub commands, never real
  programs such as `say` or `open`.
- **Fix rounds.** Notes never start another round, and the PR merges with its
  notes in the verdict comment. The owner fixes a `FAIL` in the same PR. The
  owner or the coordinator fixes a `Follow-up:` defect in a follow-up PR in the
  same run, and does not end the run with it only noted. A follow-up that needs
  a product decision, a physical phone, a provider setting or a deploy gets an
  issue under the bug rules in [Where facts live](#where-facts-live) instead,
  and so does a deferred device, hosted or staging gate. A PR gets at most two
  fix rounds. After a third `FAIL`, stop and bring it to Anthony with what still
  fails. Another round past these limits runs only when Anthony asks, and its
  brief carries a line `Another round: <his words>`.
- **Batch small PRs under one verifier.** Before you start verifiers, run
  `node scripts/quality/verify-batch.mjs`. Give each batch one verifier whose
  description starts with Verify and names every PR in it, as in
  `Verify PRs #7, #8`, and that posts a separate verdict on each PR. Start every
  verifier with the brief that `verify-batch.mjs --brief <n>...` prints, plus a
  line or two on what the change is for.
- **Arm auto-merge when you open a PR.** Run
  `pnpm run merge:pr <n> --head <head-sha> --auto` right after opening the PR,
  and again after each push, pinned to the new head. Do not wait for CI. A
  stacked PR waits until its parent merges and it targets `main` (#392). If a push
  after a `PASS` cannot be avoided, run `pnpm run merge:pr <n> --disable-auto`
  first, and re-arm only after a fresh verdict covers the new head. Also
  disarm with `--disable-auto` on Anthony's hold. Put later additions in a
  follow-up PR.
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
  `Sensitive: no`. This is the one place that defines the format. The required
  `verdict` job reads the newest comment from Anthony's account that mentions a
  verdict, and only this form counts: a heading such as `## Verdict: PASS`,
  prose, or a verdict with no `Sensitive` line is unreadable. Posting a fresh
  verdict reruns it. If that rerun does not start, run
  `gh run rerun <run-id> --failed`. After a rebase or retarget, run
  `node scripts/quality/verdict-patch.mjs check <verdict-base> <verdict-head>`.
  `carries` keeps the verdict. `docs-tests-only` keeps it, and the listed files
  still get a review. `re-verify` needs a new verdict.

- **Rebase a stacked PR after its parent squash-merges with `--onto`.** Replay
  only the child's own commits with `git rebase --onto origin/main <old-parent-tip>`.
  A plain rebase replays the parent's commits, which `main` already holds as one
  squashed commit.

## Agent effort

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
- Start routine `Agent` helpers on Sonnet at `high` (`model: "sonnet"`) when
  pstack's per-role settings do not already cover them. This covers `Agent`
  calls only, never a session. Routine helpers are research, inventories,
  docs-only passes, lint and formatting fixes, and copy changes that only
  reword user-facing text, and that list is complete. Any other helper, or one
  you are unsure about, runs on Opus. Owners that change behavior stay on Opus.
- `verifier-model.mjs` picks each `Agent` call's model from its description and
  brief, so describe the call by its job. A verifier starts with a form of
  Verify, Re-verify or Re-check. A trail review starts with "Review" and names
  the trail, or with "Trail review". An audit starts with "Audit", or with a
  task id and then "audit". A routine helper starts with its routine kind, as
  the verifier-model rule lists them. A pstack role that `~/.claude/rules/pstack-models.md` puts on Sonnet starts with
  its role name: How explorer, How explainer, Why investigator, Reflect,
  Hillclimb or Arena cross-judge. Keep other PR and issue numbers out of a
  small verifier's brief, and write `Sensitive: yes` in the brief of any audit
  of sensitive work. The hook sets the model only, so pass `effort: "high"`
  yourself.
- When Anthony raises usage limits or cost, offer `/pstack:setup-pstack`, which
  sets the model and effort for each pstack role.
- `.claude/settings.json` sets `autoCompactWindow` to `233000`, so a JustGO
  session compacts at about 200k. Agents do not need to track their own
  context.
- A coordinator hands itself off to a fresh session at a milestone, on its own
  judgment, because Anthony runs several tasks at once and should not have to
  (Anthony, 2026-11-14). A coordinator is a session that starts sessions or
  verifiers, merges PRs or tracks a phase. A milestone is a merged PR stack, a
  finished phase step, or a decision made with its work handed out. Hand off at
  the first milestone after the session has compacted once or its context, from
  `get_usage`, passes about 150k. Past 150k, `context-handoff.mjs` denies a
  manager every new agent but a verifier. A turn that another session's report
  or an automated event started can only propose a session card, so a
  coordinator past the limit hands off on Anthony's next message. A
  single-task builder does not hand off: it keeps starting agents and relies on
  auto-compaction. Never hand off in the middle of a change, with uncommitted
  work, or while Anthony waits on an answer from this session. To hand off:
  1. Write a resume note of at most about 40 lines: the goal, what landed with
     PR links, open PRs and their verdict state, decisions and who made them,
     the sessions still running with their links, the next steps and the
     decision trail path.
  2. Start the new session with `start_session`, `context: "fresh"` and the
     note as its `background`, in this session's checkout. Never fork it, which
     copies the long context, and never set its `model`. When the app refuses
     the start, propose it as a card instead.
  3. Tell Anthony in one line with the new session's link, and then start no
     more work here. Pass each report that still arrives here from sessions this
     one started on to the new session with `SendMessage`.
- Keep multi-step browser work out of a long session, because every screenshot
  stays in the context that each later turn rereads. A coordinator reads pages
  with `get_page_text` or `read_page` and takes at most one or two screenshots.
  A walkthrough of more steps, such as a provider dashboard, a secrets screen, a
  sign-in or anything Anthony must do at the screen, goes to its own short
  session started with `context: "fresh"`. Its brief gives the exact steps and
  the links Anthony needs, and asks for a short report back with no secret
  values.
- A coordinator gives each UI builder one screen, or one flow that stays on one
  screen, never a whole phase of screens, because a builder with several
  screens compacts partway through and loses what it compared. Screens that
  share a component get the component first, in its own PR, and then one
  builder per screen.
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

- Clean up worktrees that the `sweep-worktrees` hook keeps, such as ones with
  uncommitted work or outside `.claude/worktrees/`, by hand with pstack's
  worktree-cleanup playbook (`poteto-mode/playbooks/worktree-cleanup.md`). A
  temporary task worktree may be retired once its work is verified on the PR
  branch that carries it, or on `main`. It need not wait for the PR to merge.
- Anthony authorizes removal of eligible temporary task worktrees once the
  playbook's checks pass and no uncommitted, untracked or ignored unique material
  or active use remains. This standing permission applies only to JustGO. It does
  not authorize branch deletion or removal of a worktree still in use. Merge and
  archive approvals remain separate.
