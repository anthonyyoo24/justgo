<a id="phase-16"></a>

# Phase 16 plan, paid subscriptions through Superwall

JustGO launches paid, with a hard paywall (Anthony, 2026-11-19). Starting a challenge needs a subscription. Recovery, settings, legal pages, data export and deletion stay free.
Superwall's paywall editor shows the paywall and buys through StoreKit. The JustGO API decides access, and it verifies every purchase with Apple.
The offer is Annual US$59.99 with a 7-day free trial, preselected and marked "Save 50%", and Monthly US$9.99 with no trial.
Guests can buy without signing in. Continuing without sign-in gives the phone an anonymous server account, and a later Apple or Google sign-in keeps that account and its subscription.
The program enforces one rule. No client flag, Superwall status or webhook payload unlocks paid use until the API has confirmed the subscription with Apple.
PRs are P16-1 to P16-19. P16-13 to P16-15 were added on 2026-11-20 and run before P16-9 finishes. P16-17, the trial reminder, was added on 2026-12-03. P16-18, daily challenge reminders, and P16-19, the Transit venue, were added on 2026-12-04. Appendix E keeps the nine subscription rules and the decisions in force.

## How to read this

One box is one unit of work. Every box names the evidence that checks it. A nested box is a sub-step of the box above it. Check a box only when its evidence exists, a file, a log line, a screenshot, a test run, or a SHA. The body is a how-to. The appendices explain and record.

The program runs `pstack/skills/poteto-mode/playbooks/autopilot-full.md` with the JustGO limits in `AGENTS.md`. Agents merge through `pnpm run merge:pr` once one independent verifier posts a covering verdict. Anthony's items are the owner steps in **Arm the program** and the review-gated PRs P16-9, P16-10 and P16-11, which stop at merge-ready until he has looked.

Where this skeleton says swarm, JustGO runs one verifier per PR (`AGENTS.md`, Git and autonomy). That verifier runs the ten live lanes below as its checklist.

Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

## Program checklist

### Arm the program

- [ ] State the protocol and this plan to Anthony, then stop. Start execution only on his explicit go.
- [ ] Confirm Anthony has said payments may start. Phase 16 blocks the App Store launch, which is paid.
- [ ] Read these at program start. Re-read them at every tick.
  - [ ] `git show origin/main:AGENTS.md`
  - [ ] `git show origin/main:docs/implementation-plan/phase-16-billing.md`
  - [ ] `git show origin/main:.claude/skills/verify-justgo/SKILL.md`
  - [ ] `pstack/skills/poteto-mode/playbooks/autopilot-full.md`, `pstack/skills/poteto-mode/playbooks/opening-a-pr.md` and `pstack/skills/poteto-mode/playbooks/shipping.md` from the installed pstack plugin.
- [ ] Anthony finishes the owner steps. Each box names its evidence.
  - [x] Paid Apps agreement, tax and banking are signed in App Store Connect Business as an individual on November 20, 2026. Evidence is the agreement status in `docs/operations/APPLE_SETUP.md`.
  - [ ] JustGO is enrolled in the App Store Small Business Program. Evidence is Apple's acceptance email date in `docs/operations/APPLE_SETUP.md`.
  - [ ] The subscription group `JustGO Pro` holds `com.anthonyyoo.justgo.pro.annual` (US$59.99, 7-day free trial) and `com.anthonyyoo.justgo.pro.monthly` (US$9.99, which the paywall's "Save 50%" on the annual plan assumes). Prices for CA and UK come from Apple's price table. Evidence is the product list in `docs/operations/APPLE_SETUP.md`.
  - [ ] An In-App Purchase key exists. Its key ID and issuer ID are recorded, and the `.p8` file stays in his password manager. Evidence is the key ID in `docs/operations/APPLE_SETUP.md`, with no secret.
  - [ ] Anthony can open the Superwall project, and the app and the In-App Purchase key are connected there. Evidence is a screenshot with keys masked.
  - [ ] Superwall answers in writing on the fee basis, a DPA, deleting one user's data, appAccountToken from `identify()`, and which events `eventTrackingBehavior` keeps. Evidence is the reply saved under `.local/phase-16/`.
- [ ] Answer every unproven question in Appendix A by prototype before **Spawn owners**. Record the branch, the SHA and the evidence there.
- [ ] On Anthony's go, arm the audit tick as `/loop 1h` with the tick prompt below. Never leave the cadence to memory.
- [ ] Use this tick prompt, verbatim. "Re-read the execution playbook from trunk. Audit the operation against it and fix drift in this tick. Probe every active lane and judge progress by side effects only. Stand down a stuck lane and dispatch its replacement now. Then post a short status message to the operator in chat only when the audit found a tracked change that no earlier status message reported, such as a PR opened, a code-ready head, a round launched or closed, a verdict, a merge, a stuck agent and the action taken, a blocker added or cleared, or a decision only the operator can make. Name every such change and nothing else. Do not repeat a table, the merged list, or an unchanged blocker. If the audit found none, end the turn with no reply text. Either way, log this tick's row in your decision trail. The row names the items reported, or none."
- [ ] On Anthony's hold or stand-down, send every owner a zero-writes order at once.

### Spawn owners

- [ ] Spawn one owner per PR with the full lifecycle that `pstack/skills/poteto-mode/playbooks/autopilot-full.md` names. Each owner works in its own worktree and branch.
- [ ] Follow this dependency graph. Start dependent work only after its parent merges.
  - [ ] P16-1, P16-2, P16-7 and P16-12 are independent and first. All branch from `main`.
  - [ ] P16-3 after P16-1.
  - [ ] P16-4 after P16-2 and P16-3.
  - [ ] P16-5 after P16-4.
  - [ ] P16-6 after P16-4.
  - [ ] P16-8 after P16-2 and P16-5.
  - [ ] P16-13 after P16-4 and P16-5.
  - [ ] P16-14 after P16-13 and P16-8.
  - [ ] P16-15 after P16-13.
  - [ ] P16-9 after P16-7, P16-8 and P16-14.
  - [ ] P16-10 after P16-9.
  - [ ] P16-11 after P16-6, P16-9 and P16-14.
  - [ ] P16-18 and P16-19 branch from `main`. P16-17 already put `expo-notifications` in the binary.
- [ ] Hold the file boundaries. API PRs touch only `apps/api/**`, `packages/contracts/**` and the docs they make necessary. Mobile PRs touch only `apps/mobile/**` and their docs. P16-12 touches only `docs/legal/**`, `docs/operations/**`, the legal reader and its tests, `scripts/quality/policy-copy.test.mjs` and the analytics rule in `AGENTS.md`.
- [ ] Hold the review gate. P16-9, P16-10 and P16-11 change an interaction. They wait for Anthony's review in chat with screenshots and a video before merge.
- [ ] Keep every paid path behind `BILLING_ENABLED` on the API and the matching mobile flag until #110 passes. Free access stays the default.
- [ ] Keep the new onboarding, with its daily reminders, behind `EXPO_PUBLIC_ONBOARDING_ENABLED`, off by default. The PR that turns it on waits for Anthony.

### PR mechanics, for every PR

- [ ] Use `gh` for every PR operation.
- [ ] Open the PR ready, never draft, per **Opening a PR**, with `gh pr create --base main`. The description has the sections Why, What changed, Scope, Tradeoffs, Blast Radius and Verification, in that order.
- [ ] Run the checks that `AGENTS.md` **Choosing checks** names for the change once before the PR-facing push. Push with hooks on.
- [ ] Remove dead code and needless comments before each commit.
- [ ] Triage every review comment on its merits. A finding without a shown failure is a note.
- [ ] Merge `main` in before the code-ready report. Merge it again only at merge prep, on a conflict, on a CI failure that comes from `main`, or when a known change to the same files lands.

### Verdict and merge, for every PR

- [ ] One verifier that did not write the PR runs at the code-ready head. Start it with the brief from `node scripts/quality/verify-batch.mjs --brief <n>`. The verifier hook picks its model. It reads CI for the full suites, runs the focused tests, runs the ten live lanes and the perf block, and posts the verdict in the format `AGENTS.md` defines.
- [ ] Only a shown defect blocks, and a shown defect always does. A `FAIL` names the failing command, the reproduced bug or the board difference on a `Failure shown:` line. Anything else is a note and the verdict is `PASS+NOTES`. A defect `main` already had goes on a `Follow-up:` line and gets its own fix PR. A failure on trunk behavior in a lane marked `Regression lane against trunk.` is recorded against trunk and does not block the PR. A PR gets at most two fix rounds, each with a fresh verifier.
- [ ] Merge only through `pnpm run merge:pr <n> --head <head-sha> --auto`, armed at open and after each push. A verdict carries across a merge from `main` only when `verdict-patch.mjs` says `carries` or `docs-tests-only`.

### Boot recipe, for every live lane

API lanes run against loopback `justgo_test` and the fixture API. Web lanes drive the app through `verify-justgo` in the built-in browser pane. Native lanes drive a development build in the iOS Simulator through the simulator control tool, with the StoreKit configuration file from P16-7 attached.

- [ ] `git fetch origin <head-branch> && git checkout <head SHA>`.
- [ ] Run `pnpm run db:local` and `pnpm run db:migrate`, then start the API and the app the way `verify-justgo` describes. For native lanes, build the development client with `pnpm --filter @justgo/mobile run ios` and wait for the first screen.
- [ ] Deliver input only through `verify-justgo`, the simulator tool or `curl` against the loopback API. Read the database read-only with `psql` on `justgo_test`.
- [ ] Save every screenshot or response to `.local/phase-16/<pr-id>/lane-<n>/<slug>` and return the paths with the report.

## Split the API schema into a folder (P16-1)

**Depends on.** None.

**Files.**

- [ ] Delete `apps/api/src/db/schema.ts`.
- [ ] Create `apps/api/src/db/schema/identity.ts`, `schema/catalog.ts`, `schema/activity.ts` and `schema/index.ts`.
- [ ] Edit `apps/api/drizzle.config.ts` and every import of the old path, including `scripts/backups/ledger-coverage.test.mjs` and `apps/api/tests/db/migration-metadata.test.ts`.
- [ ] Edit `scripts/quality/sensitive-paths.mjs` so the new `apps/api/src/db/schema/` folder stays sensitive, and its cases in `scripts/quality/verify-batch.test.mjs`.

**Build.**

- [ ] Move each table, policy and helper into the file for its area with no change to any definition. `schema/index.ts` re-exports all of them. Keep the move in its own commit.

**You see.**

- [ ] `pnpm --filter @justgo/api exec drizzle-kit generate` prints `No schema changes, nothing to migrate`.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `scripts/backups/ledger-coverage.test.mjs` reads the new folder and still passes. Run `pnpm run test:architecture`.
- [ ] API typecheck and tests pass. Run `pnpm --filter @justgo/api run typecheck && pnpm --filter @justgo/api run test`.
- [ ] Database suites pass. Run `pnpm run test:db`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus high` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run `pnpm run db:migrate` on a fresh `justgo_test` at trunk and head and dump `pg_dump --schema-only`. Save `schema-diff.txt`. Pass when the two dumps are identical.
- [ ] Lane 2. Run `drizzle-kit generate` at the head. Save `generate.txt`. Pass when it reports no changes.
- [ ] Lane 3. Call `GET /v1/access` as a guest. Save `guest-access.json`. Pass when it returns `free_beta` as on trunk.
- [ ] Lane 4. Sign in a fixture account and call `GET /v1/sessions/current`. Save `session.json`. Pass when the response matches trunk.
- [ ] Lane 5. Upload one completion for a fixture account and read it back from `justgo.completions`. Save `completion-row.txt`. Pass when the row exists with the fixture owner.
- [ ] Lane 6. Run delete-all for a fixture account. Save `epoch.txt`. Pass when `data_epoch` rose by one.
- [ ] Lane 7. Read the guest catalog. Save `catalog.json`. Pass when it lists the same cards as trunk.
- [ ] Lane 8. Run the private-schema sweep in `managed-session-check.integration.test.ts`. Save `sweep.txt`. Pass when it passes.
- [ ] Lane 9. Run `node scripts/backups/ledger-coverage.test.mjs` through `node --test`. Save `ledger.txt`. Pass when it passes.
- [ ] Lane 10. Open the web app through `verify-justgo`, start and finish one challenge. Save `challenge-done.png`. Pass when the success screen shows.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. API cold typecheck time in seconds.
- [ ] Probe. Run `pnpm --filter @justgo/api run typecheck` three times each at trunk and head, interleaved.
- [ ] Baseline. Record the trunk median first.
- [ ] Rule. Fail when the head median is more than 10% above trunk.

**Review gate.** None. P16-1 is not review-gated.

**Merge.**

- [ ] A covering verdict at the exact head SHA.
- [ ] Review comments triaged.
- [ ] `main` merged in after the verdict, with `verdict-patch.mjs` saying `carries`.
- [ ] The owner merges through `pnpm run merge:pr`.

## Let the access contract carry a paid source (P16-2)

**Depends on.** None.

**Files.**

- [ ] Edit `packages/contracts/src/access.ts` and `packages/contracts/src/access.test.ts`.
- [ ] Edit the API readers of `hasVerifiedAccess()` in `apps/api/src/access/guest.ts`, `apps/api/src/challenges/service.ts` and `apps/api/src/progress/service.ts`, and their tests.

**Build.**

- [ ] Widen `accessResponseSchema.source` to `free_beta`, `subscription` and `guest_subscription`, and add the product ID for paid sources. The existing `expiresAt` carries the verified Apple expiry.
- [ ] Replace the 60-second freshness cutoff in `hasVerifiedAccess()` with the verified expiry, as rule 3 says.
- [ ] Keep installed free builds working. The API keeps sending `free_beta` while `BILLING_ENABLED` is off, and the PR records the update path for old builds once it is on.

**You see.**

- [ ] A `subscription` response with a future `expiresAt` passes `hasVerifiedAccess()` an hour after `checkedAt`.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `access.test.ts` gains cases for each source, an expired subscription, a missing expiry and the old 60-second case. Run `pnpm --filter @justgo/contracts run test`.
- [ ] Root build and typecheck pass. Run `pnpm run build:contracts && pnpm run typecheck`.
- [ ] OpenAPI tests pass. Run `pnpm --filter @justgo/api exec vitest run tests/http/openapi.test.ts`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus high` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Call `GET /v1/access` as a guest at trunk and head. Save `access-trunk-head.json`. Pass when both return `free_beta`.
- [ ] Lane 2. Feed a `subscription` response with a future expiry to the contract parser in a Node REPL. Save `parse-sub.txt`. Pass when it parses and is verified.
- [ ] Lane 3. Feed an expired `subscription`. Save `parse-expired.txt`. Pass when it is not verified.
- [ ] Lane 4. Feed a `guest_subscription`. Save `parse-guest.txt`. Pass when it parses.
- [ ] Lane 5. Feed an unknown source. Save `parse-unknown.txt`. Pass when parsing fails.
- [ ] Lane 6. Open the web app as a guest and start a challenge. Save `guest-start.png`. Pass when the challenge starts.
- [ ] Lane 7. Sign in a fixture account in the web app and start a challenge. Save `account-start.png`. Pass when it starts.
- [ ] Lane 8. Open the generated OpenAPI document. Save `openapi-access.json`. Pass when the access schema lists the three sources.
- [ ] Lane 9. Run the exported-web smoke. Save `exported-web.txt`. Pass when `pnpm run test:exported-web` passes.
- [ ] Lane 10. Run the saved journeys. Save `journeys.txt`. Pass when `pnpm run test:journey` passes.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Median time of 10,000 `accessResponseSchema.parse` calls.
- [ ] Probe. A Node script times the loop at trunk and head, interleaved three times.
- [ ] Baseline. Record the trunk median first.
- [ ] Rule. Fail when the head is more than 20% slower.

**Review gate.** None. P16-2 is not review-gated.

**Merge.**

- [ ] A covering verdict at the exact head SHA.
- [ ] Review comments triaged.
- [ ] `main` merged in after the verdict, with `verdict-patch.mjs` saying `carries`.
- [ ] The owner merges through `pnpm run merge:pr`.

## Add the billing tables (P16-3)

**Depends on.** P16-1.

**Files.**

- [ ] Create `apps/api/src/db/schema/billing.ts` and the next migration under `apps/api/drizzle/`.
- [ ] Edit `apps/api/tests/db/fixtures/applied-migration-hashes.json`, `scripts/backups/snapshot.mjs` and `docs/operations/APPLE_SETUP.md`.

**Build.**

- [ ] Add `justgo.app_store_subscriptions`, keyed by Apple's original transaction ID, with the owner user ID (null for a guest purchase), product, environment, verified expiry, revocation time, the latest transaction ID and the appAccountToken.
- [ ] Add `justgo.billing_events`, keyed by the Superwall event ID, so a redelivered event is a no-op.
- [ ] Force RLS on both tables, grant only to `justgo_runtime`, and list them in the recovery ledger or as dump-only.

**You see.**

- [ ] `\d justgo.app_store_subscriptions` in `psql` shows forced RLS and no grant to `anon`, `authenticated` or `PUBLIC`.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] The private-schema sweep covers the new tables. Run `pnpm run test:db`.
- [ ] `migration-metadata.test.ts` lists the migration under `unapplied`. Run `pnpm --filter @justgo/api run test`.
- [ ] Ledger coverage passes. Run `pnpm run test:architecture`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus high` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Trunk has no billing tables, so record that and migrate a trunk database forward to the head. Save `migrate-forward.txt`. Pass when the migration applies with no error and existing rows survive.
- [ ] Lane 2. As `justgo_runtime` with no owner context, select from both tables. Save `rls-empty.txt`. Pass when zero rows return.
- [ ] Lane 3. As `anon`, select from both tables. Save `anon-denied.txt`. Pass when permission is denied.
- [ ] Lane 4. Insert two events with the same Superwall ID. Save `dedupe.txt`. Pass when the second insert conflicts.
- [ ] Lane 5. Insert a guest subscription with a null owner. Save `guest-row.txt`. Pass when it saves.
- [ ] Lane 6. Run the identity purge for a fixture account that owns a subscription row. Save `purge.txt`. Pass when the row follows the ledger rule that the PR documents.
- [ ] Lane 7. Run `reconcileLedger` after a restore. Save `ledger-restore.txt`. Pass when the billing rows come back as the ledger lists.
- [ ] Lane 8. Run delete-all for that account. Save `delete-all.txt`. Pass when the subscription row stays, since access survives delete-all.
- [ ] Lane 9. Try to change a user ID that owns a subscription. Save `id-immutable.txt`. Pass when `users_id_immutable` refuses it.
- [ ] Lane 10. Start a challenge in the web app. Save `challenge.png`. Pass when it starts as on trunk.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Time for `pnpm run db:migrate` on a fresh database.
- [ ] Probe. Run it three times each at trunk and head, interleaved, on a dropped and recreated `justgo_test`.
- [ ] Baseline. Record the trunk median first.
- [ ] Rule. Fail when the head median is more than 2 seconds above trunk.

**Review gate.** None. P16-3 is not review-gated.

**Merge.**

- [ ] A covering verdict at the exact head SHA.
- [ ] Review comments triaged.
- [ ] `main` merged in after the verdict, with `verdict-patch.mjs` saying `carries`.
- [ ] The owner merges through `pnpm run merge:pr`.

## Verify a purchase with Apple (P16-4)

**Depends on.** P16-2 and P16-3.

**Files.**

- [ ] Create `apps/api/src/billing/apple.ts`, `apps/api/src/billing/verify.ts` and their tests under `apps/api/tests/billing/`.
- [ ] Edit `packages/contracts/src/` for the request and response, `apps/api/src/config.ts` and `apps/api/src/build-app.ts`.

**Build.**

- [ ] Add `POST /v1/billing/verifications`. The phone sends the transaction ID that Superwall's purchase or restore produced. The server asks the App Store Server API for that transaction through `outboundFetch()`, before any owner transaction opens, and checks Apple's signature.
- [ ] For a signed-in owner, accept the transaction only when its appAccountToken is empty or equals the owner ID, then save it under that owner. For a guest, save it with no owner and return a `guest_subscription` access response. P16-13 replaces the guest path, since a guest then verifies with its guest account's bearer.
- [ ] Read the Apple key from function secrets through `config.ts`. Keep the route off unless `BILLING_ENABLED` is on.

**You see.**

- [ ] A sandbox transaction ID returns `status: verified`, `source: subscription` and the Apple expiry.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `apps/api/tests/billing/verify.test.ts` covers a valid signature, a forged signature, a wrong environment, a token for another owner, a revoked transaction and Apple returning 5xx. Run `pnpm --filter @justgo/api exec vitest run tests/billing`.
- [ ] `owner-transaction.test.ts` still refuses I/O inside an owner transaction. Run `pnpm run test:edge`.
- [ ] Database cases for both owner paths. Run `pnpm --filter @justgo/api run test:db:file tests/billing/verify.integration.test.ts`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus high` at the PR head, per the boot recipe. Apple is replaced by a loopback stub that signs with a test chain.

- [ ] Lane 1. Regression lane against trunk. Trunk has no verification route, so record the 404 there and gate a full verification at the head. Save `verify-ok.json`. Pass when the head returns verified access and the row exists.
- [ ] Lane 2. Post a transaction whose signature fails. Save `forged.json`. Pass when the API refuses it and writes nothing.
- [ ] Lane 3. Post a transaction whose token names another owner. Save `wrong-owner.json`. Pass when the API refuses it.
- [ ] Lane 4. Post as a guest. Save `guest.json`. Pass when the response is `guest_subscription` and the row has no owner.
- [ ] Lane 5. Make the stub return 503. Save `apple-down.json`. Pass when the API returns 503 `UNAVAILABLE` and writes nothing.
- [ ] Lane 6. Make the stub redirect. Save `redirect.json`. Pass when the API fails without following it.
- [ ] Lane 7. Post the same transaction twice. Save `replay.json`. Pass when both succeed and one row exists.
- [ ] Lane 8. Post a revoked transaction. Save `revoked.json`. Pass when access is not granted.
- [ ] Lane 9. Turn `BILLING_ENABLED` off. Save `flag-off.json`. Pass when the route is absent.
- [ ] Lane 10. Grep the API log for the transaction and key material. Save `log-scan.txt`. Pass when no key and no signed payload appear.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Server time for one verification against the loopback stub, excluding the stub's own delay.
- [ ] Probe. Trunk has no route, so time 50 head requests and, interleaved, 50 `GET /v1/access` requests at trunk and head as the end-to-end baseline.
- [ ] Baseline. Record the trunk `GET /v1/access` p95 first.
- [ ] Rule. Fail when verification p95 exceeds 300 ms or the head `GET /v1/access` p95 is more than 10% above trunk.

**Review gate.** None. P16-4 is not review-gated.

**Merge.**

- [ ] A covering verdict at the exact head SHA.
- [ ] Review comments triaged.
- [ ] `main` merged in after the verdict, with `verdict-patch.mjs` saying `carries`.
- [ ] The owner merges through `pnpm run merge:pr`.

## Read access from verified subscriptions (P16-5)

**Depends on.** P16-4.

**Files.**

- [ ] Create `apps/api/src/access/paid-access.ts` and its tests.
- [ ] Edit `apps/api/src/build-app.ts` to pick paid or free access by `BILLING_ENABLED`.

**Build.**

- [ ] `createPaidAccess()` returns the guest reader, the entitlement reader and the upload eligibility reader from the saved Apple rows.
- [ ] Upload eligibility follows rule 9. A completion started while a verified subscription covered it stays eligible after expiry.
- [ ] Delete-all keeps access, because rows belong to the owner, not the data epoch.

**You see.**

- [ ] With the flag on, an owner with no row gets `unpaid`, and an owner with an unexpired row gets `verified` until its expiry.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `paid-access.test.ts` covers no row, a valid row, an expired row, a revoked row and a row for another owner. Run `pnpm --filter @justgo/api exec vitest run tests/access`.
- [ ] The rule 9 upload cases and the delete-all access case in `sync.integration.test.ts` pass with the flag on. Run `pnpm run test:db`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus high` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. With the flag off, call `GET /v1/access` as a guest and an account at trunk and head. Save `flag-off.json`. Pass when both return `free_beta`.
- [ ] Lane 2. With the flag on, call it for an owner with no row. Save `unpaid.json`. Pass when it returns `unpaid`.
- [ ] Lane 3. Seed a valid row and call it. Save `paid.json`. Pass when it returns `verified` with the row's expiry.
- [ ] Lane 4. Seed an expired row. Save `expired.json`. Pass when it returns `unpaid`.
- [ ] Lane 5. Upload a completion started inside the covered period after expiry. Save `late-upload.json`. Pass when the upload succeeds.
- [ ] Lane 6. Upload a completion started after expiry. Save `uncovered-upload.json`. Pass when the upload is refused.
- [ ] Lane 7. Run delete-all, then call access. Save `after-delete-all.json`. Pass when access stays verified.
- [ ] Lane 8. Read another owner's access through a forged request field. Save `forged-owner.json`. Pass when only the bearer's owner is read.
- [ ] Lane 9. As a guest with the flag on and no guest subscription, read the guest catalog. Save `guest-catalog.json`. Pass when it returns 403 `ACCESS_REQUIRED`.
- [ ] Lane 10. Stop the database and call access. Save `db-down.json`. Pass when it returns 503 `UNAVAILABLE`.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. p95 of `GET /v1/access` for a signed-in owner.
- [ ] Probe. 200 requests each at trunk and head with the flag on at head, interleaved in batches of 20.
- [ ] Baseline. Record the trunk p95 first.
- [ ] Rule. Fail when the head p95 is more than 15 ms above trunk.

**Review gate.** None. P16-5 is not review-gated.

**Merge.**

- [ ] A covering verdict at the exact head SHA.
- [ ] Review comments triaged.
- [ ] `main` merged in after the verdict, with `verdict-patch.mjs` saying `carries`.
- [ ] The owner merges through `pnpm run merge:pr`.

## Receive Superwall webhooks and repair from Apple (P16-6)

**Depends on.** P16-4.

**Files.**

- [ ] Create `apps/api/src/billing/webhook.ts`, `apps/api/src/billing/repair.ts` and their tests.
- [ ] Edit `apps/api/src/build-app.ts`, `docs/operations/APPLE_SETUP.md` and `docs/operations/SERVER_RELEASES.md`.

**Build.**

- [ ] Add `POST /v1/billing/superwall-events`. Check the Svix signature and timestamp before reading the body, save the event ID once, and then confirm the subscription with Apple, as P16-4 does. The webhook payload never grants access by itself.
- [ ] Add a scheduled repair that re-reads from Apple each subscription whose expiry has passed or whose last event failed, with bounded batches and a checkpoint.
- [ ] Record the webhook URL, the signing secret's name and the schedule in the operations docs, with no secret.

**You see.**

- [ ] A signed `renewal` event moves the saved expiry forward after Apple confirms it.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `webhook.test.ts` covers a valid signature, a bad signature, an old timestamp, a duplicate event, out-of-order renewal and expiration, a refund and Apple down. Run `pnpm --filter @justgo/api exec vitest run tests/billing`.
- [ ] Repair cases resume from the checkpoint after a crash. Run `pnpm run test:db`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus high` at the PR head, per the boot recipe. Apple and Svix signing use loopback test keys.

- [ ] Lane 1. Regression lane against trunk. Trunk has no webhook route, so record the 404 and gate a signed renewal at the head. Save `renewal.json`. Pass when the expiry moves forward.
- [ ] Lane 2. Send an unsigned event. Save `unsigned.json`. Pass when it is refused and nothing is saved.
- [ ] Lane 3. Send a signed event with a stale timestamp. Save `stale.json`. Pass when it is refused.
- [ ] Lane 4. Send the same event twice. Save `duplicate.json`. Pass when one event row exists and both calls return 2xx.
- [ ] Lane 5. Send expiration before renewal for the same period. Save `out-of-order.json`. Pass when the final expiry matches Apple.
- [ ] Lane 6. Send a refund. Save `refund.json`. Pass when access ends once Apple confirms the revocation.
- [ ] Lane 7. Send an event whose payload claims a later expiry than Apple returns. Save `lying-payload.json`. Pass when Apple's expiry wins.
- [ ] Lane 8. Kill the repair job mid-batch and rerun it. Save `repair-resume.txt`. Pass when it resumes from the checkpoint and repeats no completed row.
- [ ] Lane 9. Make Apple return 503 during an event. Save `apple-down.json`. Pass when the API returns non-2xx so Superwall retries.
- [ ] Lane 10. Grep logs for the signing secret and payload. Save `log-scan.txt`. Pass when neither appears.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Server time to process one webhook against the loopback Apple stub, and repair time per 100 subscriptions.
- [ ] Probe. Trunk lacks both, so time 50 head webhooks and one repair over 100 seeded rows, interleaved with 50 `GET /v1/access` calls at trunk and head.
- [ ] Baseline. Record the trunk `GET /v1/access` p95 first.
- [ ] Rule. Fail when webhook p95 exceeds 500 ms, repair of 100 rows exceeds 30 seconds, or access p95 regresses more than 10%.

**Review gate.** None. P16-6 is not review-gated.

**Merge.**

- [ ] A covering verdict at the exact head SHA.
- [ ] Review comments triaged.
- [ ] `main` merged in after the verdict, with `verdict-patch.mjs` saying `carries`.
- [ ] The owner merges through `pnpm run merge:pr`.

## Install Superwall in the app (P16-7)

**Depends on.** None.

**Files.**

- [ ] Edit `apps/mobile/package.json`, `pnpm-lock.yaml` and `apps/mobile/app.config.ts`.
- [ ] Create `apps/mobile/src/app-support/billing/superwall.ts` and its test.
- [ ] Create a StoreKit configuration file for simulator testing.

**Build.**

- [ ] Add `expo-superwall` at the version the prototype proved on Expo SDK 58.
- [ ] Configure it once at startup with the public API key and `eventTrackingBehavior: 'superwallOnly'`, or `'none'` if the prototype shows paywalls and purchases still work with it.
- [ ] Call `identify()` with the owner ID on account change, and `reset()` on logout. A guest stays anonymous until P16-14 gives it a guest account, whose ID it then identifies with. Never send onboarding answers, journal text or reflections as user attributes. The one exception is the paywall headline, which may receive the onboarding values it shows as placement parameters (P16-10, Anthony, 2026-12-04).

**You see.**

- [ ] The development build launches in the simulator with Superwall configured and no crash.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `superwall.test.ts` pins the tracking option and checks that `identify()`, `reset()` and attribute calls carry only the owner ID. Run `pnpm --filter @justgo/mobile run test --runTestsByPath src/app-support/billing/superwall.test.ts`.
- [ ] Full check with online Expo Doctor. Run `pnpm run check`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus high` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Build and launch trunk and head in the simulator. Save `launch-trunk-head.png`. Pass when both reach the first screen.
- [ ] Lane 2. Sign in a fixture account. Save `identify.png`. Pass when the debug log shows one `identify` with the owner ID and nothing else.
- [ ] Lane 3. Log out. Save `reset.png`. Pass when the log shows `reset`.
- [ ] Lane 4. Stay a guest. Save `guest.png`. Pass when no `identify` call happens. After P16-14, a guest identifies with its guest account ID.
- [ ] Lane 5. Capture the network with the simulator proxy while opening the app. Save `network.txt`. Pass when Superwall requests carry no journal or onboarding text.
- [ ] Lane 6. Start and finish a challenge. Save `challenge.png`. Pass when it works as on trunk, since no gate exists yet.
- [ ] Lane 7. Run the web export. Save `export-web.txt`. Pass when `export:web` succeeds and the web bundle loads no Superwall native module.
- [ ] Lane 8. Run the token canary test. Save `canary.txt`. Pass when `AppProvider.token-canary.test.tsx` passes.
- [ ] Lane 9. Run `analytics-packages.test.mjs`. Save `analytics.txt`. Pass when it passes and the PR records the decision on listing Superwall.
- [ ] Lane 10. Kill the app during launch three times. Save `relaunch.png`. Pass when it opens each time.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Cold start to first screen in the simulator, and the iOS app binary size.
- [ ] Probe. Five cold starts each at trunk and head, interleaved, timed from launch to the first screen's accessibility label.
- [ ] Baseline. Record the trunk median and size first.
- [ ] Rule. Fail when the head median is more than 300 ms slower or the binary grows by more than 8 MB.

**Review gate.** None. P16-7 is not review-gated.

**Merge.**

- [ ] A covering verdict at the exact head SHA.
- [ ] Review comments triaged.
- [ ] `main` merged in after the verdict, with `verdict-patch.mjs` saying `carries`.
- [ ] The owner merges through `pnpm run merge:pr`.

## Save verified access on the phone (P16-8)

**Depends on.** P16-2 and P16-5.

**Files.**

- [ ] Create `apps/mobile/src/app-support/access/paid-access.ts` and its test.
- [ ] Edit `apps/mobile/src/app-support/access/admission.ts` and the providers that hydrate access.

**Build.**

- [ ] Save the API-verified status, expiry and last check time, scoped to the account, as rule 2 says. Switch it on account change.
- [ ] Use an unexpired saved value at once, offline too (rule 3). Refresh on open, foreground and reconnect when missing or older than five minutes, coalesced (rule 4). No polling (rule 6).
- [ ] Keep access on network failure before expiry (rule 7). At expiry require an online check (rule 8).
- [ ] `canStartChallenge()` reads this snapshot when the paid flag is on, and returns true when it is off.

**You see.**

- [ ] With the flag on and a saved unexpired snapshot, the app starts a challenge in airplane mode.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `paid-access.test.ts` mounts the real provider with a controllable vault, `fetch`, AppState and fake clock, and covers rules 2 to 8 and an account switch. Run `pnpm --filter @justgo/mobile run test --runTestsByPath src/app-support/access/paid-access.test.ts`.
- [ ] Mobile typecheck and lint. Run `pnpm --filter @justgo/mobile run typecheck && pnpm run lint`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus high` at the PR head, per the boot recipe, on the web app with the fixture API.

- [ ] Lane 1. Regression lane against trunk. With the flag off, start a challenge at trunk and head. Save `flag-off.png`. Pass when both start.
- [ ] Lane 2. Flag on, verified fixture account. Save `verified-start.png`. Pass when the challenge starts.
- [ ] Lane 3. Flag on, unpaid fixture account. Save `unpaid-blocked.png`. Pass when starting is refused.
- [ ] Lane 4. Verified account, then block the API and reload. Save `offline-start.png`. Pass when the challenge still starts.
- [ ] Lane 5. Advance the fixture clock past expiry while offline. Save `expired-offline.png`. Pass when starting is refused.
- [ ] Lane 6. Switch from a verified account to an unpaid one. Save `switch.png`. Pass when the second account is refused.
- [ ] Lane 7. Wait six minutes in the foreground with the network log open. Save `no-poll.txt`. Pass when no access request is made.
- [ ] Lane 8. Background and foreground after six minutes. Save `foreground-refresh.txt`. Pass when exactly one request is made.
- [ ] Lane 9. Open settings, legal pages, export and delete as an unpaid account. Save `free-areas.png`. Pass when every one opens.
- [ ] Lane 10. Upload an earlier completion after expiry. Save `late-upload.png`. Pass when it syncs.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Time from app open to an enabled start button for a verified account.
- [ ] Probe. Ten web reloads each at trunk and head, interleaved, timed from navigation start to the button's enabled state.
- [ ] Baseline. Record the trunk median first.
- [ ] Rule. Fail when the head median is more than 100 ms slower.

**Review gate.** None. P16-8 is not review-gated.

**Merge.**

- [ ] A covering verdict at the exact head SHA.
- [ ] Review comments triaged.
- [ ] `main` merged in after the verdict, with `verdict-patch.mjs` saying `carries`.
- [ ] The owner merges through `pnpm run merge:pr`.

## Give each guest an anonymous server account, API side (P16-13)

**Depends on.** P16-4 and P16-5. P16-13, P16-14 and P16-15 were added on 2026-11-20 and run before P16-9 finishes.

A guest gets a Supabase anonymous user and a JustGO account when they continue without signing in. The account holds no name, no email and no private history. It exists so a guest's purchase, access check and catalog download have an owner. Signing in later links Apple or Google to that same Auth user, so the account and its subscription stay.

**Files.**

- [ ] Edit `apps/api/src/identity/managed-verifier.ts`, `apps/api/src/identity/managed-service.ts`, `apps/api/src/billing/verify.ts`, the owner routes that refuse a guest account, and `packages/contracts/src/` for the session response.
- [ ] Create a migration after `0029_billing_answer_order.sql`, with its schema change in `apps/api/src/db/schema/` and its pin in `apps/api/tests/db/fixtures/applied-migration-hashes.json` under `unapplied`.
- [ ] Add tests under `apps/api/tests/identity/` and `apps/api/tests/billing/`.
- [ ] Edit `apps/api/scripts/fixture-providers.ts` so journeys can make an anonymous user and link it.
- [ ] Edit `docs/operations/ACCOUNT_SYNC_SETUP.md` for the anonymous sign-in setting and its rate limit.

**Build.**

- [ ] With `BILLING_ENABLED` on, the managed verifier accepts a Supabase user whose `is_anonymous` is true and who has no identity. It still refuses an anonymous user with an identity, and any other user without an Apple or Google identity. With the flag off, it refuses anonymous users as today.
- [ ] `managed_auth_accounts` gains a `guest` column, set from the verified Auth user at each exchange. A trigger lets it change from true to false and never back.
- [ ] `POST /v1/auth/session` makes the `users` row and the mapping for a guest as it does for an account, and its response says whether the account is a guest.
- [ ] A guest account may call `GET /v1/access`, `GET /v1/challenges`, `POST /v1/billing/verifications`, the `/v1/auth/session` and `/v1/auth/logout` routes, and `DELETE /v1/account`. Completion restores, journal sync, delete-all, attempts, progress and account export refuse it with 403 and write nothing.
- [ ] Verification needs a bearer. Remove the no-owner guest path from `verify.ts`. The migration makes `app_store_subscriptions.user_id` NOT NULL and drops the null-owner branch of `owner_or_verified_guest`. No hosted database has run the billing migrations, so no row has a null owner.
- [ ] The move rule. A verified transaction whose row belongs to a guest account moves to the caller, guest or signed in. A row that belongs to a signed-in account stays, and any other caller gets 409 `CONFLICT`. The appAccountToken check refuses only a token that names a different signed-in account. The migration replaces `owner_fixed` so an owner can change only away from a guest account. Webhooks and repair still never move an owner.
- [ ] `GET /v1/guest/access` and `GET /v1/guest/challenges` stay for builds with billing off, such as today's TestFlight builds. With billing on they keep answering `unpaid`.

**You see.**

- [ ] With billing on, an anonymous Supabase token exchanges at `POST /v1/auth/session`, verifies a sandbox transaction and reads the level-1 catalog from `GET /v1/challenges`.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `managed-verifier.test.ts` covers an anonymous user with the flag on and off, an anonymous user with an identity, and a linked user. Run `pnpm --filter @justgo/api run test`.
- [ ] Database cases for a guest exchange, the `guest` column going from true to false and refusing to go back, every refused owner route, verification as a guest, a link that keeps the user and its row, a move from a guest, a refused move from a signed-in account, and a guest deletion. Run `pnpm run test:db`.
- [ ] Contracts and OpenAPI. Run `pnpm run build:contracts && pnpm run typecheck`, and `pnpm run test:edge`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus high` at the PR head, per the boot recipe, against the fixture API.

- [ ] Lane 1. Regression lane against trunk. With the flag off, exchange an anonymous token at trunk and head. Save `flag-off.json`. Pass when both refuse it with 401 and write nothing.
- [ ] Lane 2. With the flag on, exchange an anonymous token. Save `guest-exchange.json`. Pass when it returns a guest session, with one `users` row and one mapping marked guest.
- [ ] Lane 3. Read the catalog as the new guest. Save `guest-unpaid.json`. Pass when it returns 403 `ACCESS_REQUIRED`.
- [ ] Lane 4. Verify a transaction as the guest, then read the catalog. Save `guest-paid.json`. Pass when the row's owner is the guest and level-1 cards return.
- [ ] Lane 5. As the guest, call completion restores, journal sync, delete-all, attempts and export. Save `guest-refused.json`. Pass when each returns 403 and no row changes.
- [ ] Lane 6. Link Apple to the same Auth user in the fixture and exchange again. Save `link.json`. Pass when the user ID is unchanged, the mapping is no longer guest and the row keeps its owner.
- [ ] Lane 7. Verify a second guest's transaction as a different signed-in account. Save `move.json`. Pass when the row moves to that account.
- [ ] Lane 8. Verify that same transaction as a third caller. Save `move-refused.json`. Pass when it returns 409 and the row is unchanged.
- [ ] Lane 9. Delete a paid guest's account, then verify its transaction as a new guest. Save `deleted-guest.json`. Pass when the deletion leaves a `managed_auth_deletions` row and the row moves to the new guest.
- [ ] Lane 10. Grep the API log for bearer tokens and signed payloads. Save `log-scan.txt`. Pass when none appear.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. p95 of `POST /v1/auth/session` and `GET /v1/challenges`.
- [ ] Probe. 100 requests each for a signed-in account at trunk and head, and for a guest at head, interleaved in batches of 20.
- [ ] Baseline. Record the trunk p95 for the signed-in account first.
- [ ] Rule. Fail when either head p95 is more than 10% above trunk.

**Review gate.** None. P16-13 is not review-gated. It is sensitive, so its verdict says `Sensitive: yes`.

**Merge.**

- [ ] A covering verdict at the exact head SHA.
- [ ] Review comments triaged.
- [ ] `main` merged in after the verdict, with `verdict-patch.mjs` saying `carries`.
- [ ] The owner merges through `pnpm run merge:pr`.

## Make the guest account on the phone and keep it through sign-in (P16-14)

**Depends on.** P16-13 and P16-8.

**Files.**

- [ ] Edit `apps/mobile/src/app-support/identity/auth/managed-auth.ts`, `types.ts`, `managed-controller.ts` and `managed-state.ts`, with their tests.
- [ ] Edit `apps/mobile/src/app-support/providers/AppProvider.tsx`, `apps/mobile/src/app-support/access/paid-access.ts` and `apps/mobile/src/app-support/billing/superwall.ts`, with their tests.
- [ ] Edit `apps/mobile/test-support/journey-managed-auth.ts`, `e2e/support/managed-account.ts` and the affected journeys.
- [ ] Edit `docs/operations/ACCOUNT_SYNC_SETUP.md` for the guest account and sign-in linking.

**Build.**

- [ ] Add `signInAnonymously()` to `ManagedAuth`, on the same Supabase client and Keychain storage as sign-in.
- [ ] With the billing flag on, Continue enters guest mode at once, as today. The app then makes the guest account in the background with an anonymous sign-in and `POST /v1/auth/session`. A guest saved before this build gets one at its next launch. A failure retries on open, foreground and reconnect. Offline, the guest still enters the app, and the paywall says it cannot check yet. With the flag off, no account is made.
- [ ] The guest account's bearer goes only to access, the catalog and verification. The local collection, journal, history and iCloud stay as today. The snapshot keeps `account` null for a guest and adds the guest account ID.
- [ ] `PaidAccess` owns access by the guest account ID. Superwall's `identify()` gets the guest account ID, so the appAccountToken of a guest purchase names it. The catalog reads `GET /v1/challenges` with the guest bearer.
- [ ] Sign-in from a guest links the provider to the anonymous user with `linkIdentity`, so the Auth user, the JustGO account and its subscription stay the same. #492 adoption then moves the phone's collection into the account as today.
- [ ] When the provider identity already belongs to an account (`IDENTITY_EXISTS`), the app signs in to that account instead, and #492 adoption runs as today. The app then reads the phone's current subscription from the store, as a restore does, and verifies it with the new bearer, so the API moves the row under the P16-13 move rule. The app revokes the guest account's JustGO session and leaves the account to P16-15.
- [ ] A guest account that the server deleted answers 401. The app then makes a new guest account and never sends the guest to sign-in for it.
- [ ] A guest's Delete all data also deletes the guest account through `DELETE /v1/account`, then makes a new one.
- [ ] The journey auth fake supports anonymous sessions and linking them.

**You see.**

- [ ] With billing on, a fresh install that taps Continue has a guest account in the database. After buying, it downloads the catalog. After signing in with Apple, it has the same user ID and keeps access.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `managed-controller.test.ts` covers Continue online and offline, retry on foreground and reconnect, the flag off, link on sign-in, `IDENTITY_EXISTS` with the re-verify, a deleted guest account and a restart during each step. Run `pnpm --filter @justgo/mobile run test --runTestsByPath src/app-support/identity/auth/managed-controller.test.ts`.
- [ ] `AppProvider.test.tsx` checks which requests carry the guest bearer, and `AppProvider.token-canary.test.tsx` passes with the anonymous refresh token among its secrets. Run `pnpm --filter @justgo/mobile run test`.
- [ ] Affected journeys. Run `pnpm run test:journey`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus high` at the PR head, per the boot recipe, on the web app with the fixture API, and in the iOS Simulator with the StoreKit file for lanes 4 to 6.

- [ ] Lane 1. Regression lane against trunk. With the flag off, tap Continue at trunk and head. Save `flag-off.png`. Pass when neither makes a `users` row and the guest catalog loads.
- [ ] Lane 2. With the flag on, tap Continue on a fresh install. Save `guest-account.png`. Pass when one guest account exists and the app reaches the next screen without waiting on the network.
- [ ] Lane 3. Tap Continue offline, then reconnect. Save `offline-continue.png`. Pass when the guest enters the app offline and exactly one guest account appears after reconnect.
- [ ] Lane 4. Buy as a guest and download the catalog. Save `guest-buy.png`. Pass when the row's owner is the guest account and cards show.
- [ ] Lane 5. Sign in with a new Apple identity. Save `link.png`. Pass when the user ID is unchanged, the account is no longer a guest, access stays verified and the local history moved.
- [ ] Lane 6. Sign in with an identity that already owns an account. Save `existing.png`. Pass when the phone is in that account, the subscription row moved to it and the local history moved.
- [ ] Lane 7. Kill the app during guest account creation, three times. Save `relaunch.png`. Pass when the app ends with one working guest account.
- [ ] Lane 8. Delete the guest account on the server, then reopen. Save `recreate.png`. Pass when the app makes a new guest account and never shows sign-in.
- [ ] Lane 9. Read the network log as a guest through a challenge and a reflection. Save `network.txt`. Pass when no completion, journal or reflection request leaves the phone.
- [ ] Lane 10. Run the token canary. Save `canary.txt`. Pass when `AppProvider.token-canary.test.tsx` passes.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Time from tapping Continue to the next screen, and from Continue to a ready guest account.
- [ ] Probe. Ten fresh web installs each at trunk and head, interleaved.
- [ ] Baseline. Record the trunk median to the next screen first.
- [ ] Rule. Fail when the head is more than 50 ms slower to the next screen, or the guest account takes more than 2 seconds against the loopback API.

**Review gate.** None. Sign-in looks the same. It is sensitive, so its verdict says `Sensitive: yes`.

**Merge.**

- [ ] A covering verdict at the exact head SHA.
- [ ] Review comments triaged.
- [ ] `main` merged in after the verdict, with `verdict-patch.mjs` saying `carries`.
- [ ] The owner merges through `pnpm run merge:pr`.

## Clean up abandoned guest accounts (P16-15)

**Depends on.** P16-13.

**Files.**

- [ ] Create `apps/api/scripts/guest-account-cleanup.ts` beside `auth-deletion-cleanup.ts`, with its test, and a script in `apps/api/package.json`.
- [ ] Edit `docs/operations/ACCOUNT_SYNC_SETUP.md` for the command and when to run it.

**Build.**

- [ ] The command picks guest accounts made more than 30 days ago that hold no subscription unexpired in the last 30 days. It deletes each one through the account deletion path, so each gets a `managed_auth_deletions` row and `auth:cleanup` deletes its Auth user. It never touches a signed-in account. It takes at most 100 per run and has `--dry-run`.
- [ ] It needs the `justgo_migrator` connection, like `auth:cleanup`. Running it against staging or production is a deploy step and needs Anthony's go. Scheduling it is a `gate` issue.
- [ ] Anonymous Auth users that never reached `POST /v1/auth/session` exist only in Supabase. The doc gives the Supabase SQL that deletes them, run only with Anthony's go.

**You see.**

- [ ] `--dry-run` on `justgo_test` lists an old unpaid guest and leaves a paid guest and a signed-in account out.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Database cases for an old unpaid guest, a young guest, a guest with a live subscription, a guest whose subscription lapsed 31 days ago, a linked account and a batch limit. Run `pnpm --filter @justgo/api run test:db:file tests/scripts/guest-account-cleanup.integration.test.ts`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus high` at the PR head, against loopback `justgo_test`.

- [ ] Lane 1. Regression lane against trunk. Run `auth:cleanup` at trunk and head on the same seed. Save `auth-cleanup.txt`. Pass when both finish the same pending deletions.
- [ ] Lane 2. Run `--dry-run` on a mixed seed. Save `dry-run.txt`. Pass when it lists only the expected guests and writes nothing.
- [ ] Lane 3. Run it for real. Save `run.txt`. Pass when only those guests are soft-deleted, each with a deletion row.
- [ ] Lane 4. Run it twice. Save `rerun.txt`. Pass when the second run finds nothing.
- [ ] Lane 5. Seed 250 old guests. Save `batch.txt`. Pass when one run takes 100.
- [ ] Lane 6. Call `GET /v1/access` with a cleaned guest's token. Save `cleaned-401.json`. Pass when it returns 401.
- [ ] Lane 7. Verify a cleaned guest's lapsed transaction as a new guest. Save `resubscribe.json`. Pass when the row moves to the new guest.
- [ ] Lane 8. Point it at a non-loopback URL. Save `refuse-remote.txt`. Pass when it refuses without a migrator connection.
- [ ] Lane 9. Stop the database mid-run. Save `db-down.txt`. Pass when it fails without a half-deleted account.
- [ ] Lane 10. Grep its output for tokens and user data. Save `log-scan.txt`. Pass when only counts and user IDs appear.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Time for one run of 100 deletions.
- [ ] Probe. Three runs on a seed of 10,000 guests.
- [ ] Baseline. Record the time of `auth:cleanup` for 100 pending rows at trunk first.
- [ ] Rule. Fail when a run takes more than 30 seconds.

**Review gate.** None. P16-15 is not review-gated. It is sensitive, so its verdict says `Sensitive: yes`.

**Merge.**

- [ ] A covering verdict at the exact head SHA.
- [ ] Review comments triaged.
- [ ] `main` merged in after the verdict, with `verdict-patch.mjs` saying `carries`.
- [ ] The owner merges through `pnpm run merge:pr`.

## Show the hard paywall and verify each purchase (P16-9)

**Depends on.** P16-7, P16-8 and P16-14.

**Files.**

- [ ] Create `apps/mobile/src/app-support/billing/paywall.ts` and its test.
- [ ] Edit the challenge start path and `apps/mobile/src/app-support/billing/superwall.ts`.

**Build.**

- [ ] When `canStartChallenge()` refuses, register the Superwall placement `start_challenge`, gated in the dashboard. Superwall shows the paywall Anthony designs in its editor.
- [ ] After `purchased` or `restored`, send the transaction to `POST /v1/billing/verifications` at once, bypassing the five-minute threshold (rule 5). Unlock only on a verified response. Show an honest pending state while it runs. A guest verifies with its guest account's bearer from P16-14.
- [ ] A cancelled or failed purchase returns to the previous screen with nothing unlocked.
- [ ] The paywall is hard. It has no close button and no sign-in link. Sign-in stays on JG 4 Welcome, and "Pro" naming stays (Anthony, 2026-12-04).
- [ ] Follow the canvas paywall row, boards PW 1–8 in navy (Appendix D). PW 1 (trial explainer) and PW 2 (trial reminder ask) show for the annual plan only. PW 8 keeps its copy as drawn (Anthony, 2026-12-04). P16-17 ships PW 8 as the trial reminder notification, so P16-9 adds no second one.

**You see.**

- [ ] In the simulator with the StoreKit file, buying the annual plan shows the trial and then starts the challenge after the API verifies it.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `paywall.test.ts` covers purchased, cancelled, pending, failed, restored, verification refused and verification unavailable. Run `pnpm --filter @justgo/mobile run test --runTestsByPath src/app-support/billing/paywall.test.ts`.
- [ ] Affected journeys. Run `pnpm run test:journey`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus high` at the PR head, per the boot recipe, in the iOS Simulator with the StoreKit file.

- [ ] Lane 1. Regression lane against trunk. Trunk has no paywall, so record that and gate the flow at the head. A guest taps start, sees the paywall, buys the annual plan and starts the challenge. Save `guest-buy.png`. Pass when the challenge starts after verification.
- [ ] Lane 2. A signed-in account buys monthly. Save `account-buy.png`. Pass when the row has the owner ID.
- [ ] Lane 3. Cancel the purchase sheet. Save `cancel.png`. Pass when nothing unlocks.
- [ ] Lane 4. Make the API refuse verification. Save `refused.png`. Pass when the app explains it and stays locked.
- [ ] Lane 5. Block the API during verification. Save `pending.png`. Pass when the app shows pending and unlocks once the API returns.
- [ ] Lane 6. Restore on a fresh install. Save `restore.png`. Pass when access returns after verification and the row moves to the new guest account.
- [ ] Lane 7. Check the paywall for price, period, trial terms, auto-renew text, Terms of Use, Privacy Policy and Restore. Save `disclosures.png`. Pass when every item is visible.
- [ ] Lane 8. Use VoiceOver on the paywall. Save `voiceover.png`. Pass when every button has a label.
- [ ] Lane 9. Turn the paid flag off. Save `flag-off.png`. Pass when no paywall shows.
- [ ] Lane 10. Kill the app after purchase and before verification, then reopen. Save `crash-resume.png`. Pass when verification completes and no second purchase is asked.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Time from tapping start to the paywall on screen, and from purchase success to the challenge starting.
- [ ] Probe. Trunk has no paywall, so time ten head runs of each and, interleaved, ten trunk and head runs of tapping start with the flag off.
- [ ] Baseline. Record the trunk flag-off start time first.
- [ ] Rule. Fail when the paywall takes more than 1.5 seconds, the unlock after purchase more than 3 seconds against the loopback API, or the flag-off start regresses more than 10%.

**Review gate.** Anthony reviews before merge.

- [ ] Copy lane 1, 4, 5 and 7 screenshots into `.local/phase-16/media/P16-9-review-<slug>.png`.
- [ ] Record a 30 to 60 second simulator video of a guest buying and starting a challenge. Save it as `.local/phase-16/media/P16-9-review.mp4`.
- [ ] Post the screenshots and the video in chat. Stop at merge-ready. Wait for the operator, Anthony, to approve.

**Merge.**

- [ ] A covering verdict at the exact head SHA.
- [ ] Review comments triaged.
- [ ] `main` merged in after the verdict, with `verdict-patch.mjs` saying `carries`.
- [ ] The owner merges through `pnpm run merge:pr` after Anthony's approval.

## Build onboarding from the Gleam reference (P16-10)

**Depends on.** P16-9.

**Files.**

- [ ] Create `apps/mobile/src/features/onboarding/` with its screens, state and tests.
- [ ] Edit the root stack, `scripts/quality/routes.test.mjs` and the welcome route.
- [ ] JG 4 Welcome replaces the old Welcome. Its own held PR drops the Welcome line from `scripts/quality/policy-copy.test.mjs` and changes the Privacy Policy draft to match (Anthony, 2026-12-04).

**Build.**

- [ ] Build the navy onboarding row JG 1–43 from the canvas (Appendix D), behind `EXPO_PUBLIC_ONBOARDING_ENABLED`, off by default. Turning it on waits for Anthony.
- [ ] Keep the answers on the phone. Only the paywall headline may use them, passed as `onboarding_complete` placement parameters (Anthony, 2026-12-04).
- [ ] Use one length, 60 days. Every date, on JG 43 and on the paywall headline, is the start date plus 60 days (Anthony, 2026-12-04).
- [ ] Count only the steps a person sees in the progress bar, so a skipped quiz branch never makes it jump. "Step N of 43" on the boards is board order only. A skipped quiz answer scores a plain default that the builder records.
- [ ] JG 37 sets the daily challenge reminders that P16-18 schedules.
- [ ] End onboarding at the `onboarding_complete` placement, which shows the same paywall.
- [ ] Drop JG 8 (the attribution question) and JG 11b (when does it start). Ask no gender question, and show no invented reviews or ratings. The score (JG 33) and the outcome promises stay (Anthony, 2026-12-04).

**You see.**

- [ ] A new install walks the questions, shows the starting point and lands on the paywall.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Component tests cover each screen with role and label queries, back navigation and saved answers. Run `pnpm --filter @justgo/mobile run test --runTestsByPath src/features/onboarding`.
- [ ] Route tests pass. Run `pnpm run test:architecture`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus high` at the PR head, per the boot recipe, on the web app and in the simulator.

- [ ] Lane 1. Regression lane against trunk. Trunk opens to the access gate and welcome. Record that and gate a first launch at the head. Save `first-launch.png`. Pass when onboarding ends at the paywall.
- [ ] Lane 2. Answer every question and go back twice. Save `back.png`. Pass when the answers stay.
- [ ] Lane 3. Kill the app halfway and reopen. Save `resume.png`. Pass when it resumes at the same screen.
- [ ] Lane 4. Finish onboarding with an existing subscription. Save `subscribed.png`. Pass when no paywall shows.
- [ ] Lane 5. Read the network log through onboarding. Save `network.txt`. Pass when no answer leaves the phone except the paywall headline's placement parameters.
- [ ] Lane 6. Use the largest text size. Save `large-text.png`. Pass when nothing is clipped.
- [ ] Lane 7. Turn on Reduce Motion. Save `reduced-motion.png`. Pass when animations are replaced.
- [ ] Lane 8. Use VoiceOver through the pledge. Save `voiceover.png`. Pass when every control is reachable and named.
- [ ] Lane 9. Sign in from JG 4's "I already have an account". Save `sign-in.png`. Pass when recovery and sign-in stay reachable without paying.
- [ ] Lane 10. Run on the smallest supported iPhone size. Save `small-screen.png`. Pass when every screen fits.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Time from cold start to the first onboarding screen, and frame drops during transitions.
- [ ] Probe. Five cold starts each at trunk and head, interleaved, timed to the first interactive screen. Record transitions with the performance monitor.
- [ ] Baseline. Record the trunk median to the welcome screen first.
- [ ] Rule. Fail when the head median is more than 200 ms slower or any transition drops below 50 fps.

**Review gate.** Anthony reviews before merge.

- [ ] Copy lane 1, 2 and 6 screenshots into `.local/phase-16/media/P16-10-review-<slug>.png`.
- [ ] Record a 30 to 60 second video of onboarding from first launch to the paywall. Save it as `.local/phase-16/media/P16-10-review.mp4`.
- [ ] Post the screenshots and the video in chat. Stop at merge-ready. Wait for the operator, Anthony, to approve.

**Merge.**

- [ ] A covering verdict at the exact head SHA.
- [ ] Review comments triaged.
- [ ] `main` merged in after the verdict, with `verdict-patch.mjs` saying `carries`.
- [ ] The owner merges through `pnpm run merge:pr` after Anthony's approval.

## Add subscription settings and deletion handling (P16-11)

**Depends on.** P16-6, P16-9 and P16-14.

**Files.**

- [ ] Create `apps/mobile/src/features/settings/subscription/` with its row, screen and tests.
- [ ] Edit `apps/mobile/src/app-support/identity/deletion/` and `apps/api/src/identity/` for the deletion step.

**Build.**

- [ ] Settings shows the plan and renewal date, a Manage Subscription button that opens Apple's page, and Restore Purchases.
- [ ] Account deletion keeps the notice that deleting does not cancel the Apple subscription, and asks Superwall to delete that user's data by the method Superwall confirmed.
- [ ] Settings shows a guest's subscription under its guest account. Sign-in keeps or moves it as P16-14 builds, and this step adds no other handover.

**You see.**

- [ ] Settings shows `Annual, renews <date>` for a subscribed account.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Settings tests cover subscribed, trial, expired and guest states. Run `pnpm --filter @justgo/mobile run test --runTestsByPath src/features/settings/subscription`.
- [ ] Deletion and adoption cases. Run `pnpm --filter @justgo/mobile run test --runTestsByPath src/app-support/identity/deletion src/app-support/providers/activity-runtime.managed.test.ts`.
- [ ] API adoption and deletion cases. Run `pnpm run test:db`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus high` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Open settings at trunk and head. Save `settings.png`. Pass when every trunk row is still there and the head adds the subscription row.
- [ ] Lane 2. Tap Manage Subscription. Save `manage.png`. Pass when Apple's subscription page opens.
- [ ] Lane 3. Tap Restore Purchases with a sandbox subscription. Save `restore.png`. Pass when the API verifies it.
- [ ] Lane 4. Buy as a guest, then sign in. Save `adopt.png`. Pass when the account has access and the row has the owner.
- [ ] Lane 5. Sign in to a second account on the same phone. Save `second-account.png`. Pass when the restore rules in the PR decide the owner and no private history moves.
- [ ] Lane 6. Delete a subscribed account. Save `delete-notice.png`. Pass when the notice says the subscription is not cancelled.
- [ ] Lane 7. Check the Superwall deletion request after deletion. Save `superwall-delete.txt`. Pass when it ran after the owner transaction and its failure did not block deletion.
- [ ] Lane 8. Run delete-all on a subscribed account. Save `delete-all.png`. Pass when access stays.
- [ ] Lane 9. Use VoiceOver on the subscription screen. Save `voiceover.png`. Pass when every control is named.
- [ ] Lane 10. Open settings offline. Save `offline.png`. Pass when the saved plan shows and Manage stays usable.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Time to render the settings screen.
- [ ] Probe. Ten opens each at trunk and head, interleaved.
- [ ] Baseline. Record the trunk median first.
- [ ] Rule. Fail when the head median is more than 50 ms slower.

**Review gate.** Anthony reviews before merge.

- [ ] Copy lane 1, 4 and 6 screenshots into `.local/phase-16/media/P16-11-review-<slug>.png`.
- [ ] Record a 30 to 60 second video of settings, restore and deletion. Save it as `.local/phase-16/media/P16-11-review.mp4`.
- [ ] Post the screenshots and the video in chat. Stop at merge-ready. Wait for the operator, Anthony, to approve.

**Merge.**

- [ ] A covering verdict at the exact head SHA.
- [ ] Review comments triaged.
- [ ] `main` merged in after the verdict, with `verdict-patch.mjs` saying `carries`.
- [ ] The owner merges through `pnpm run merge:pr` after Anthony's approval.

## Update the privacy policy, data inventory and App Privacy answers (P16-12)

**Depends on.** None.

**Files.**

- [ ] Add `docs/legal/PRIVACY_POLICY_BILLING_CANDIDATE.md`, the billing Privacy candidate, beside `docs/legal/PRIVACY_POLICY_DRAFT.md`, which `scripts/release/check-beta.mjs` pins as the beta notice. On approval it replaces the draft, as its review note says.
- [ ] Edit the data inventory, `scripts/quality/policy-copy.test.mjs`, `sites/legal/build.test.mjs` and the analytics rule in `AGENTS.md`.
- [ ] Edit `docs/operations/APPLE_SETUP.md` for the App Privacy answers.

**Build.**

- [ ] Name Superwall as a processor, what it receives (purchase history, the owner ID, device and usage events at the chosen tracking level), why, how long, and how deletion works.
- [ ] Add Purchases and, when tracking is on, Product Interaction under App Functionality and Analytics. Nothing is used for tracking.
- [ ] Add the Terms of Use (Apple's standard EULA) and Privacy Policy links the paywall needs.
- [ ] Replace the line that says JustGO makes no server account without sign-in. With billing on, a guest gets an anonymous account with a random ID, its sign-in sessions and its subscription, and no name, email, journal or history. Say how it is deleted, and that Supabase keeps sign-in logs for it. Update the data inventory to match.

**You see.**

- [ ] The candidate, rendered with `renderSite` from `sites/legal/build.mjs`, shows the new Superwall section. `pnpm run build:legal` shows it only after the candidate replaces the draft.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Doc links and policy copy pass. Run `node --test scripts/quality/doc-links.test.mjs scripts/quality/policy-copy.test.mjs`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `opus high` at the PR head, per the boot recipe, on the built legal pages in the browser pane.

- [ ] Lane 1. Regression lane against trunk. Build the legal pages at trunk and head. Save `privacy-diff.png`. Pass when only the billing sections changed.
- [ ] Lane 2. Read the processor section. Save `processor.png`. Pass when it names Superwall and Apple.
- [ ] Lane 3. Read the retention section. Save `retention.png`. Pass when billing retention is stated.
- [ ] Lane 4. Read the deletion section. Save `deletion.png`. Pass when it says deleting does not cancel the subscription.
- [ ] Lane 5. Follow every link on the Privacy page. Save `links.txt`. Pass when none is broken.
- [ ] Lane 6. Open the page on a phone-width viewport. Save `mobile.png`. Pass when nothing scrolls sideways.
- [ ] Lane 7. Run `pnpm run build:legal --production`. Save `production.txt`. Pass when it refuses unapproved metadata until Anthony approves.
- [ ] Lane 8. Compare the App Privacy answers with the data inventory. Save `labels.txt`. Pass when they match.
- [ ] Lane 9. Read the Terms link. Save `terms.png`. Pass when it opens Apple's standard EULA.
- [ ] Lane 10. Use VoiceOver on the page. Save `voiceover.png`. Pass when headings are in order.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Built Privacy page size in bytes.
- [ ] Probe. Run `pnpm run build:legal` at trunk and head and measure the output file.
- [ ] Baseline. Record the trunk size first.
- [ ] Rule. Fail when the head page is more than 50% larger.

**Review gate.** None. P16-12 is not review-gated. Anthony approves the legal text through the legal approval flow in `docs/legal/`.

**Merge.**

- [ ] A covering verdict at the exact head SHA.
- [ ] Review comments triaged.
- [ ] `main` merged in after the verdict, with `verdict-patch.mjs` saying `carries`.
- [ ] The owner merges through `pnpm run merge:pr`.

## Remind before the trial ends (P16-17)

**Depends on.** P16-8. Its reminder line on the Manage subscription screen follows P16-11.

**Files.**

- [ ] Add `expo-notifications` with `enableRemoteNotifications: false` in `apps/mobile/app.config.ts`. Local notifications only: no push token, APNs entitlement or server.
- [ ] Create `apps/mobile/src/app-support/notifications/` with the device adapter (and its web stand-in, which returns none), `TrialReminder`, `useTrialReminder` and the explaining sheet, `TrialReminderPrompt`.
- [ ] Let `PaidAccess` expose its saved answer, whether it has loaded, and a subscription, and build the reminder in `createAppRuntime` only with billing on.

**Build.**

- [ ] While the saved verified answer is an annual subscription with `trial: true` that still renews, schedule one local reminder 2 days before `expiresAt` (Day 5 of 7): "Your JustGO free trial ends in 2 days. You can cancel in Settings before then."
- [ ] Keep a reminder that already matches its owner and time, so launches do not churn it. Reschedule when the trial end moves. Cancel when the trial converts or ends, auto-renew turns off, the plan changes, access turns unpaid, the account signs out or switches, or less than 2 days are left. While identity or the saved answer is still loading, change nothing.
- [ ] Ask in context, never at launch. While such a trial is active and the app has not asked, a sheet explains the reminder. Remind me shows the iOS prompt after the sheet leaves. Not now, a scrim tap or a drag ends the question for good. An iOS refusal is final until the user changes it in iOS Settings, and a foreground return reads the setting again. Provisional permission schedules without asking.

**You see.**

- [ ] On an annual trial, the tabs show the reminder sheet once. After Remind me and Allow, iOS lists one pending `justgo.trial-reminder` for Day 5.

**Verify, unit.**

- [ ] `TrialReminder` with a controllable clock and a fake device: schedule, idempotent launches, reschedule, cancel, sign-out, owner switch, loading, provisional, explain-then-ask, refusal, Not now and iOS Settings. Run `pnpm --filter @justgo/mobile run test --runTestsByPath src/app-support/notifications src/app-support/access/paid-access.test.ts`.

**Verify, live.**

- [ ] Build a dev client and, in the iOS Simulator with billing on and a sandbox annual trial, check the pending request's date. A physical phone shows the delivered notification. File a `gate` issue for what the Simulator cannot show.

**Follow-up.** After P16-11 lands, the Manage subscription screen says "We'll remind you on <date>, in N days." while a reminder is scheduled, and that reminders are off, with a way to iOS Settings, when permission is denied.

**Merge.**

- [ ] A covering verdict at the exact head SHA, then `pnpm run merge:pr`.

## Remind about the daily challenge (P16-18)

**Depends on.** None. P16-17 already put `expo-notifications` in the binary.

**Files.**

- [ ] Add the daily reminder schedule beside the trial reminder in `apps/mobile/src/app-support/notifications/`, the hook the JG 37 screen calls, and a Settings row. P16-10 owns the JG 37 screen in `apps/mobile/src/features/onboarding/`.

**Build.**

- [ ] JG 37 offers three local reminders: Morning 8:00, Midday 12:30 and Evening 7:00. Each time can be changed in a time sheet or turned off. Remind me shows the iOS prompt (Anthony, 2026-12-04).
- [ ] A Settings row changes the times or turns the reminders off later.
- [ ] These are not the trial reminder, which P16-17 owns.
- [ ] Both ride `EXPO_PUBLIC_ONBOARDING_ENABLED`, off by default.

**Verify, unit.**

- [ ] With a fake device and clock: schedule, change a time, turn one off, a refused permission and idempotent launches. Run `pnpm --filter @justgo/mobile run test --runTestsByPath src/app-support/notifications`.

**Verify, live.**

- [ ] In the iOS Simulator, iOS lists one pending daily request per reminder that is on, at its time. A physical phone shows the delivered notification. File a `gate` issue for what the Simulator cannot show.

**Merge.**

- [ ] A covering verdict at the exact head SHA, then `pnpm run merge:pr`.

## Add the Transit venue (P16-19)

**Depends on.** None.

**Build.**

- [ ] Add `transit` to `venueSchema` in `packages/contracts`, with its challenge cards in a new migration, so JG 36 can offer it (Anthony, 2026-12-04). The migration runs only on local `justgo_test` until a release applies it.

**Verify.**

- [ ] Run `pnpm run build:contracts && pnpm run typecheck` and `pnpm run test:db`, and read the Transit cards back from `GET /v1/challenges`.

**Merge.**

- [ ] A covering verdict at the exact head SHA, then `pnpm run merge:pr`.

## Close the program

- [ ] Every box above is checked with its evidence.
- [ ] Gate #110 passes on a physical iPhone with sandbox purchase, restore, cancel, expiry and refund, and its evidence is linked on the issue.
- [ ] With Anthony's go, set `BILLING_ENABLED` on staging, run the sandbox checks there, and file a `gate` issue for each deferred hosted or device check.
- [ ] Update `AGENTS.md` and the owning operations docs to the implemented billing rules.
- [ ] Reply to Anthony with the report `pstack/skills/poteto-mode/playbooks/autopilot-full.md` names.

## Appendix A. Prototype evidence

No prototype has run yet. Each question below stays unproven until a throwaway branch answers it, with the branch, SHA and evidence recorded here.

1. Does `expo-superwall` build and run on Expo SDK 58 and React Native 0.88 in a development build? Superwall documents Expo SDK 53 and up and iOS 16.4 for SDK 56 and up. JustGO already targets iOS 16.4.
2. With `identify()` given the owner UUID, does Superwall pass it to StoreKit as the appAccountToken? Its webhook docs hint at UUID user IDs reaching the store, but no page says so.
3. Does the purchase or restore result, or `getCustomerInfo()`, give the phone the transaction ID that P16-4 needs?
4. With `eventTrackingBehavior` at `none` or `superwallOnly`, do gated paywalls, purchases and webhooks still work?
5. Does Apple's App Store Server Library, or a WebCrypto check of the signed chain, run in the pinned Supabase Edge runtime under `pnpm run test:edge`?
6. Does a StoreKit configuration file work with an Expo development build in the simulator, so native lanes run without sandbox accounts?
7. Can a Superwall paywall show Apple's required disclosures and a trial reminder, and can Superwall delete one user's data?
8. Does linking an Apple or Google ID token to a Supabase anonymous user keep its user ID and set `is_anonymous` to false? It needs anonymous sign-ins turned on in staging Supabase, which waits for Anthony's yes.
9. After a native link fails with `identity_already_exists`, can the same provider token sign in to the existing user, or does the person see a second Apple or Google prompt?
10. Does an anonymous session persist in the Keychain through `createAuthStorage()` and refresh like a provider session?

## Appendix B. Alternatives rejected

- JustGO's own paywall screen with Superwall's purchase API. It avoids the 1% fee and keeps tracking off, but Anthony chose Superwall's paywall editor on 2026-11-19 for design and testing in the dashboard. This replaces the October 28 decision to use JustGO's own billing screen.
- RevenueCat. It has a server subscriber API and signed webhooks, but Anthony chose Superwall on 2026-11-19, keeping the October 28 choice.
- `expo-iap` with only Apple on the server. It adds no processor and no fee, but loses the paywall editor Anthony wants.
- Trusting Superwall's subscription status or webhook payload for access. Neither is signed by Apple, so the API confirms every change with Apple.
- Pointing App Store Server Notifications at the JustGO API. Superwall needs that URL for its own revenue records, so JustGO receives Superwall's webhook and confirms with Apple.
- A guest purchase with no owner, keyed by Apple's original transaction ID until sign-in. A guest could then never download the catalog, since a guest request names no purchase. Anthony chose guest server accounts on 2026-11-20.
- Serving the catalog free to guests, or sending the purchase number with each guest request. Anthony chose guest server accounts instead on 2026-11-20.
- Guest accounts made by the JustGO API without Supabase. Sign-in would then need its own merge of two accounts, while a Supabase identity link keeps one user.
- Syncing a guest's journal and history to the guest account. They stay on the phone until sign-in, as before.
- A free grace period or lifetime free access for people who used the app before billing, today the TestFlight testers. Anthony chose the same paywall and trial for everyone.

## Appendix C. Risks

- Superwall's 1% fee applies to revenue through its paywalls, above the free tier. Watch it in P16-9 and confirm the basis in writing first.
- Superwall's paywalls need its event tracking, which is close to the product analytics `AGENTS.md` keeps for Phase 17. P16-7 and P16-12 must name exactly what is sent, and the analytics rule may need a recorded exception.
- A leaked transaction ID could move a subscription away from a guest account, since a guest-held row moves to whoever verifies it. A row held by a signed-in account never moves. A restore on a new phone needs this move.
- A script can make many anonymous accounts. Supabase's anonymous sign-in limit per IP address, the JustGO `managed-auth` limit and P16-15 bound it. CAPTCHA or App Attest is a later step if abuse shows.
- With billing on, the privacy policy's line that JustGO makes no account without sign-in becomes false. P16-12 changes it, and billing stays off until Anthony approves that text.
- Installed free builds accept only `free_beta`. When `BILLING_ENABLED` turns on, old builds may stop working. P16-2 records the update path.
- Apple App Review guideline 3.1.2 requires the price, period, trial terms, auto-renew text, Terms and Privacy on the paywall. P16-9 lane 7 checks it before submission.
- Apple App Review guideline 5.1.1 rejects forced sign-in before purchase. Guest purchase covers it.
- Apple reviews outcome claims under guideline 2.3.1. The score (JG 33) and the promises on JG 43 and PW 3 stay by Anthony's choice on 2026-12-04.
- No control skill drives native purchases end to end on a physical phone. Native lanes run in the simulator with a StoreKit file, and #110 covers the physical phone.

## Appendix D. Links and reading list

- `AGENTS.md`, especially Rules and what enforces them, Security and privacy, and Git and autonomy.
- `docs/operations/APPLE_SETUP.md` for the App Store Connect app, products and keys.
- `docs/operations/ACCOUNT_SYNC_SETUP.md` for sign-in and adoption.
- The design canvas at https://claude.ai/artifact/GEL9hhsF7eKFTS7VBZUrTw. Onboarding is its navy row JG 1–43. The paywall is its navy paywall row, whose boards the canvas titles "JG 1" to "JG 8" and code and PRs call PW 1–8. Cream comes later.
- `.local/phase-16/gleam-analysis.md` for the onboarding and paywall reference. Copy it there from the brainstorm notes before P16-10 starts.
- Superwall Expo docs at https://superwall.com/docs/expo/quickstart/install and webhooks at https://superwall.com/docs/integrations/webhooks/v2.
- Apple App Store Server API at https://developer.apple.com/documentation/appstoreserverapi.
- Apple App Review Guidelines at https://developer.apple.com/app-store/review/guidelines/.
- Gate issues #110, #105 and #118.
- Keep a decision trail at `.local/decision-trails/phase-16.tsv`.

## Appendix E. Decisions and subscription rules in force

Decisions.

- Provider. Superwall (Anthony, 2026-10-28, confirmed 2026-11-19). If a prototype in Appendix A fails, ask Anthony before switching provider.
- Paywall. Hard, shown by Superwall's paywall editor (Anthony, 2026-11-19). No close button and no sign-in link, and "Pro" naming stays. The trial screens PW 1–2 apply to the annual plan only (Anthony, 2026-12-04). Recovery, settings, legal pages, data export and deletion stay reachable without paying.
- Offer. Annual US$59.99 with a 7-day free trial, preselected and marked "Save 50%", and Monthly US$9.99 with no trial. No weekly plan. CA and UK prices come from Apple's price table (Anthony, 2026-11-19). Monthly moved from US$12.99 to US$9.99, and App Store Connect must match (Anthony, 2026-12-04).
- People who used the app before billing, today the TestFlight testers. Same paywall and trial as new users. Their history and journal stay (Anthony, 2026-11-19).
- Guests. Can buy without signing in (Anthony, 2026-11-19). With billing on, continuing without sign-in makes a Supabase anonymous user and a JustGO guest account. Apple or Google sign-in links to that same user and keeps the subscription. When the identity already owns an account, the phone signs in there and the subscription moves to it. The journal and history stay on the phone (Anthony, 2026-11-20, replacing the guest purchase with no owner).
- Reference. Onboarding and paywall follow the Gleam app's screens, adapted as the Gleam analysis says (Anthony, 2026-11-19). The canvas in Appendix D now draws them, and its onboarding wins over the old skip list. JG 8 and JG 11b are dropped, and the score and the outcome promises stay (Anthony, 2026-12-04).
- Onboarding. It rides `EXPO_PUBLIC_ONBOARDING_ENABLED`, off by default, and turning it on waits for Anthony. JG 4 Welcome replaces the old Welcome, and the Welcome line leaves `policy-copy.test.mjs` with the Privacy Policy draft change in its own held PR. Its answers stay on the phone, except that the paywall headline may use them. One length, 60 days, and every date is the start date plus 60 days. Progress counts only the steps shown. Missing and failure states get plain defaults now (Anthony, 2026-12-04).
- Daily reminders. Morning 8:00, Midday 12:30 and Evening 7:00 local reminders, set on JG 37 and changed or turned off from Settings, in P16-18 (Anthony, 2026-12-04).
- Venues. Transit joins them, in P16-19 (Anthony, 2026-12-04).
- No EU storefronts at launch. As an individual seller, the EU Digital Services Act trader declaration would show Anthony's home address on the App Store. Leave the EU countries out in Pricing and Availability, and never declare "not a trader". Revisit once JustGO sells through a company (Anthony, 2026-11-20).
- Seller. JustGO launches paid with Anthony as an individual seller, and a Canadian corporation takes over after launch, so the company does not block the launch. The company has its own name and uses its accountant's or lawyer's address as its registered office, because that address becomes the public D-U-N-S and EU trader address (Anthony, 2026-11-26). `docs/operations/APPLE_SETUP.md` records the Apple side.
- Trial reminder. One local notification 2 days before an annual trial ends, asked for in context after a short explaining sheet, never at launch. No push notifications or server (Anthony, 2026-12-03).
- Keep out. No Stripe checkout, Redis or always-on worker. No client premium flag. No private-history recovery from a receipt. No provider call inside a database transaction. General analytics stays in Phase 17.

The nine subscription rules.

1. **First use.** Verify subscription access through the API before unlocking paid features. A missing verification cannot unlock first use offline.
2. **Remember verification.** Save the API-verified status, expiry and last successful check time on the phone, scoped to the account. Switch or clear it when the account changes. Never reuse another account's access or trust a client premium flag.
3. **Immediate access.** On open, use a still-valid saved verification at once, offline too. Validity depends on the verified expiry, not on a freshness cutoff or a failed background query.
4. **Background refresh.** On open, foreground return or reconnection, check when verification is missing or the last successful check is more than five minutes old. Coalesce overlapping triggers. A network failure never replaces a still-valid saved verification.
5. **Purchase and restore.** Verify through the API at once after a purchase or restore, bypassing the five-minute threshold. Keep honest pending states.
6. **No constant polling.** The free launch removed 30-second access requests and the one-minute cutoff on 2026-11-17. Do not bring them back. Five minutes passing alone triggers neither a request nor a block.
7. **Network failure before expiry.** Keep paid use from the still-valid saved verification.
8. **At the saved expiry.** Require an online check before paid use continues. A verified renewal extends access. With none, paid features lock. There is no offline grace period and no exception for finishing a challenge in progress (Anthony, 2026-09-21). Saved reps and reflections stay.
9. **Upload earlier reps after expiry.** Reps recorded while verified access was valid upload after expiry, with authentication and ownership checks. Earlier-upload eligibility stays separate from unlocking new paid activity.
