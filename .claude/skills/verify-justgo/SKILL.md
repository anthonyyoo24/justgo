---
name: verify-justgo
description: Launch, health-check, drive and clean up the JustGO web app (Expo web, fixture API, local Postgres) to prove a user-facing change works, with masked screenshots and database side effects as evidence. Use after a JustGO UI, API or data change, before claiming it works, or when asked to run, check or screenshot the app. Covers Playwright drives, the built-in browser pane and the iOS Simulator drive.
---

# Verify JustGO

Playwright, through the saved-journey wrapper, is the driver. The built-in browser pane is for interactive checks. cursor-team-kit's `control-ui` and `verify-this` are not installed. Do not look for them.

Run every command from the repository root. `bin/` paths below are relative to this skill directory: `.claude/skills/verify-justgo/bin/verify`. The [feature map](features/README.md) holds the per-feature recipes.

## Launch

Two modes share one local stack: Postgres 17 on `127.0.0.1:54329` (database `justgo_test`), the fixture API on `127.0.0.1:3000` (`apps/api/scripts/challenge-dev.ts`, the same server `pnpm --filter @justgo/api run dev:challenges` runs) and Expo web on `127.0.0.1:8081`. In a linked worktree, run `bin/verify worktree prepare` once before either mode. To run beside other checkouts, hold a verify slot first, which moves all three to the slot's ports (see [Isolate](#isolate)).

- **Scripted drive (evidence).** `bin/verify drive <feature>...`, for example `bin/verify drive challenge` or `bin/verify drive welcome challenge progress account data`. It starts the database (`pnpm run db:local`, which also creates the cluster, roles and missing `.env` files on a fresh checkout), then runs `pnpm run test:journey` with this skill's `verify.config.ts`. The wrapper validates the loopback database roles, refuses occupied ports, builds contracts, migrates (migrations seed the challenge catalog), starts both services, runs the drives and stops the services. Ready is built in: each drive waits for the deck's `I'll do it, accept challenge` button before acting.
- **Saved journeys.** `pnpm run test:journey` runs every journey spec in `e2e/` except the exported-web smoke (`testIgnore` in `e2e/playwright.config.ts`) through the same wrapper, and `pnpm run test:journey e2e/<name>.spec.ts` runs one. Install the pinned browser first with `pnpm exec playwright install chromium`. Failures write `.local/journey-results` and `.local/journey-report`.
- **Exported-web smoke.** After `pnpm --filter @justgo/mobile run export:web`, `pnpm run test:exported-web` serves `apps/mobile/dist/` from its own server on `127.0.0.1:8093` (`JUSTGO_EXPORTED_WEB_PORT`) and never reuses a running one. Its fence rejects every `/v1` request, so it needs no API, database or account. Reports go to `.local/exported-web-report/` and `.local/exported-web-results/`. Run it before `export:ios`, which replaces the same `dist/`.
- **Interactive (built-in browser pane).** `bin/verify serve` starts the database, migrates and starts the same two services with the journeys' commands and environment, records their process groups in `.local/verify-justgo/serving.json` and returns when both answer. Then run `bin/verify doctor`. Ready means doctor reports `"state": "serving"`. Open `http://127.0.0.1:8081/welcome` (a slot's app port when one is held) with `preview_start`, and resize the tab to 390x844, the journeys' viewport. The first page load compiles the bundle and can take a minute.

Set `JUSTGO_VERIFY_RUN_ID` to name the run. Otherwise it is a UTC timestamp plus the first feature, or `serve`.

## Doctor

`bin/verify doctor` is read-only. It prints JSON and exits 1 when the instance is not worth driving.

- `state: idle`: no fixture ports are listening and no serve record exists. Drive or serve from here. A stopped database is fine.
- `state: serving`: the ports belong to the process groups `bin/verify serve` recorded and run from this checkout. `/ready` is 200 and `/__fixtures/accounts` answers (the fixture API, not the deployable one). The bundle Metro serves has API origin `http://127.0.0.1:3000` (the slot's API port when one is held), `EXPO_PUBLIC_PROJECT_ROOT` in this checkout, the guarded journey environment, and none of the hosted origins saved in `apps/mobile/.env*`.
- `state: broken`: read `problems`. A port owned by a process this skill did not start means someone else's server. Do not drive it and do not kill it. Report it.

It also reports the checkout's HEAD, branch and changed-file count, migration status (`current`, `pending`, or `ahead of this checkout` when another branch migrated `justgo_test`), and `justgo.users` and `justgo.attempts` counts. The counts need a running database, so start it first (`pnpm run db:local`, or any earlier `drive` or `serve`). Run doctor before and after a drive. Matching counts prove fixture cleanup.

## Drive

Scripted drives live in `drives/<feature>.spec.ts`. They use the journey fixtures from `e2e/support/fixtures.ts`: the request fence that aborts any `/v1` request outside the fixture API, the attempt-payload check, Sentry interception and teardown that deletes every account the run's fixture API registered. Accounts come from `signInFixture` and `continueAsGuest` in `e2e/support/managed-account.ts`. Seed dated history only with `seedManagedHistory` (`e2e/support/managed-data.ts`), which places attempts inside the browser's local day through `e2e/support/seed-times.ts`.

To check a new behavior, add a step or a new drive file that follows `drives/challenge.spec.ts`: locate by role and accessible name, assert the visible result, call `capture(page, feature, step)` after each user-visible step, read side effects back with `fixtureDatabase` or `localJournalEntries`, and finish with `writeProof`. Use only synthetic text constants. Run the new drive with `bin/verify drive <feature>`.

In the pane, drive with `find` and `computer` clicks on the same names the feature files list. Provider sign-in uses the synthetic fixture provider: choose `Sign in with Apple` on Welcome. `/preview` shows presentation-only states: `/preview?mode=welcome`, `?mode=icloud-sync&state=<state>`, `?mode=diagnostics`, and `?progressState=empty|error|loading|syncing`. Previews make no writes.

## Compare with the design board

When a change builds or restyles a screen that a design board draws, compare the two before you end the task, whether you wrote the change or verify it. The plan step that owns the change names its boards and where to read them. A board described in a PR is not the board.

1. Open the board and the head's screen side by side in the built-in browser pane at the same 390 px width, in every theme the board draws.
2. Walk the board from top to bottom. List each element that is missing or extra, out of order, a different size or spacing, color, weight or copy, or in a different state such as selected or disabled. Read colors and sizes from the board's HTML and the app's computed styles, not from screenshots alone.
3. A plan decision that departs from the board, such as changed copy, is not a difference. Where the board is silent, keep the current behavior and say so.
4. The author fixes every difference and compares again. A verifier reports each one the change brings on a `Failure shown:` line, and one `main` already had on a `Follow-up:` line. Record matches or differs per screen and theme in the PR's Verification section.
5. Web does not prove native rendering. Compare on the iOS Simulator too when the plan asks for it. Otherwise the author files a `gate` issue for it, and a verifier names the gap in a note.

## Evidence

Everything for a run goes to `.local/verify-justgo/<run-id>/`. `.local/` is gitignored. Do not commit evidence unless the owner asks.

- `<feature>/NN-<step>.png`: screenshots that mask textboxes and recovery-key text, the same mask as the journeys' failure screenshots.
- `<feature>/NN-<step>.aria.yml`: the accessibility tree with the route on its first line, with input values and recovery keys masked.
- `<feature>/proof.json`: side effects read back after the action, such as server attempt and journal-version counts, local journal entries, revoked-session status and ZIP contents.
- `report/index.html`: the Playwright report. `serve` runs also hold `fixture-api.log` and `expo-web.log`.

Proof standard: drive the user's path (buttons, links, tabs), never internal setters or app debug hooks. Capture each step and the resulting state, not only the last screen. Read side effects from Postgres or the browser's stores. Journey traces, videos and automatic screenshots stay off because they retain credentials. Never save a downloaded ZIP or a token.

For pane checks, save screenshots under the same run folder and read `read_network_requests` with pattern `/v1/`. Every request must go to `http://127.0.0.1:3000`. The Playwright request fence does not exist in the pane.

## Cleanup

- After a scripted drive, the wrapper has stopped the API and Expo, and the fixture teardown has deleted its accounts. Postgres stays up for the next drive. `bin/verify stop` stops it when a `bin/verify` command started it. So does a `serve` that refused to start.
- After `serve`, run `bin/verify stop`. When doctor confirms the recorded services still own their ports, it deletes the accounts the served fixture API registered (by running `drives/cleanup.spec.ts` against that API). Otherwise it skips that cleanup and exits 1. It then stops only the recorded process groups, waits for the ports to free and removes `serving.json`. When a foreign process holds `:3000`, `stop` skips the cleanup, keeps `serving.json` and exits 1.
- In the pane, clear the app origin before closing the tab. Its profile persists across sessions, so the guest identity and journal would carry into the next run. Run this with `javascript_tool`:

  ```js
  for (const { name } of await indexedDB.databases())
    indexedDB.deleteDatabase(name);
  localStorage.clear();
  sessionStorage.clear();
  ```

- Before `git worktree remove`, run `bin/verify worktree teardown`. The root `.gitignore` ignores `.local` as a folder or a link, so staging a folder never stages the link. While the link exists, every `.local` path, such as `.local/journey-results` and `.local/journey-report`, writes into the main checkout's `.local` and replaces that checkout's copy.
- `bin/verify stop` also stops the database when a `bin/verify` command started it (marker `.local/verify-justgo/database-started`, or `database-started` in the slot's folder). Otherwise it leaves the database running. Never stop a database or kill a process by name.
- Cleanup never touches `.local/verify-justgo/<run-id>/`. Confirm the evidence is still there before you report.

## Helpers

- `bin/verify doctor | drive <feature>... | serve [--native] | native build|drive <case>...|clean | stop | worktree prepare|teardown | slot acquire [--wait <minutes>]|release`: the entry point. Run it from the repository root.
- `bin/verify worktree prepare`: in a linked worktree, creates the main checkout's `.local` when it is missing, links `.local` to it, replaces any linked `node_modules` with `pnpm install --frozen-lockfile` and starts the database as `serve` and `drive` do, so `bin/verify stop` stops one it started. Its `db:local` writes the missing `.env` files. It refuses in the main checkout and when `.local` is a folder or links elsewhere. `bin/verify worktree teardown` refuses while this worktree is serving, removes only the `.local` link and prints the `git worktree remove` command to run from the main checkout.
- `bin/doctor.ts`: the read-only health report behind `doctor`.
- `bin/slots.ts acquire|release|env`: the slot registry, its ports and the variables a held slot exports.
- `bin/serve.ts start|stop`: starts and stops the interactive services and records their process groups.
- `bin/native.ts build|drive|clean`: the simulator build, the AXe drive and its cases, and build cleanup.
- `drives/evidence.ts`: `capture` and `writeProof` for screenshots, accessibility trees and side-effect proofs.
- `drives/cleanup.spec.ts`: fixture-account teardown against a served API.
- `verify.config.ts`: the Playwright config that `drive` and `stop` layer over `e2e/playwright.config.ts`.

CI type-checks these files through `pnpm run typecheck:journey`.

## Isolate

Up to three instances run side by side, one per verify slot. Without a slot, a checkout uses the shared instance below, and only one checkout on the machine can use it at a time. Each instance runs one drive at a time. Queue further drives into one `bin/verify drive a b c` invocation. It launches once and runs the drives in order (`workers: 1` in `e2e/playwright.config.ts`).

- Slots: run `bin/verify slot acquire [--wait <minutes>]` in the checkout before `serve` or `drive`. It prints the slot's variables and records the owner (this checkout, the calling session's pid and its start time) in `slots.sqlite` under the main checkout's `.local/verify-justgo/slots/`. Every later `bin/verify` command in that checkout exports them. It waits 10 minutes by default, then lists the holders and exits 1, so give the Bash call a timeout above the wait. Acquiring again returns the same slot. When you finish, run `bin/verify stop`, then `bin/verify slot release`, which refuses while the slot is serving. A hold whose session has ended (its pid is gone or was reused) or whose worktree is gone is reclaimed by the next `acquire`, and its checkout falls back to the shared instance. `JUSTGO_VERIFY_SLOTS` (1 to 9) changes the count of 3.
- Slot `k` serves the API on `127.0.0.1:310k` and Expo web on `:810k`, so open `http://127.0.0.1:810k/welcome`. It runs its own Postgres 17 cluster on `:5435k`, created by `db:local` in `.local/verify-justgo/slots/<k>/postgres` with the same roles and database name `justgo_test`, so the loopback guards still hold. Its `serving.json` and database marker live in that folder too. `db:local` writes no `.env` files for a slot, and the slot's variables win over `apps/api/.env`. `doctor` reports `"slot"`.

- Ports: without a slot, the harness binds `127.0.0.1:3000` and `:8081` and refuses occupied ports before migrating. `JUSTGO_JOURNEY_API_PORT` and `JUSTGO_JOURNEY_APP_PORT` move them, but that only separates sockets.
- Base path: `JUSTGO_JOURNEY_API_PREFIX=/functions/v1/api` mounts the fixture API under that path on the same loopback port, for drives, journeys, `serve` and `doctor`. The app is then built with `http://127.0.0.1:3000/functions/v1/api`, and every API request path must start with `/functions/v1/api/v1/`. Set the variable for every command of the run, `doctor` and `stop` included. `JUSTGO_JOURNEY_API_TRAILING_SLASH=1` builds the app with that base plus one `/`, to check that the client drops it. Neither variable can change the host.
- Database: without a slot, every instance shares the one `justgo_test` database in the main checkout's `.local/postgres`, and every launch migrates it. A second worktree on another branch can migrate it ahead of this checkout. Doctor reports that. `db:local` uses the current folder's `.local`, so in a fresh worktree it creates a second cluster on the same port. `bin/verify worktree prepare` links the worktree's `.local` to the main checkout's before `db:local`, so `db:local` reuses that cluster and writes only the missing `.env` files. Do not copy the hosted-origin `apps/mobile/.env.local` or `.env.development.local`.
- Data: slots share no database. Lanes on one instance stay apart through fixture accounts. Each run's fixture API registers only its own accounts and rate-limit buckets, and teardown deletes only those.
- Memory: one launched instance plus headless Chromium took system free memory from 64% down to 31-36% across two runs on the owner's 8 GB Mac.
- Side by side on the 16 GB Mac mini (M4, 10 cores) on 2026-11-24, with other sessions running: one slot serving took system free memory from about 50% to 48-50%, three serving left 44%, and three serving with one headless page each left 47%, with swap flat at about 4.7 GB. `bin/verify drive welcome challenge progress account data` (7 tests) took 18 s wall with 48% minimum free memory alone, 19 s and 48% for two slots at once, and 20 s and 37% for three at once. Every run passed. CPU load stayed below 5 on 10 cores. Memory sets the cap, so measure again before raising it.
- Do not run `pnpm run test:journey`, `pnpm run test:db` or `pnpm run test:coverage` while the shared instance is serving. They use the same ports or database.

## Native

Proven on the iOS Simulator on 2026-11-22 (#114): Welcome, the account case (sign-in, relaunch, provider switch, logout) and the challenge case (accept, complete, reflect, Progress, relaunch). It needs Xcode, an iOS simulator runtime, CocoaPods and the [AXe](https://github.com/cameroncooke/AXe) CLI (`brew install cameroncooke/axe/axe`). Ask Anthony before installing any of them. Android is out of scope.

1. `bin/verify native build` makes a local Debug simulator app under `.local/verify-justgo/native-build/`. It runs `expo prebuild --platform ios --clean` with no `EXPO_PUBLIC_*` variables and no dotenv, so the app gets the default fixture-safe config (development bundle ID, Apple sign-in only, no iCloud, Google client or Sentry upload), then `pod install` and an ad-hoc signed `xcodebuild`. It uses no signing identity, uploads nothing and never touches App Store Connect. It took about 7 minutes cold on the 16 GB Mac mini. Rebuild only after a native or config change. JavaScript changes reach the app through Metro.
2. `bin/verify serve --native` starts the same database, fixture API and journey environment as `serve`, but Metro serves iOS instead of web. Metro maps `expo/virtual/env` to the guarded journey environment and the managed-auth module to `test-support/journey-native-managed-auth.ts`, the fixture provider with its session in the app's real Keychain storage. Storage and journal fault seams stay web-only. Run `bin/verify doctor`. It reads the iOS bundle and reports `"platform": "ios"`.
3. `bin/verify native drive <case>...` (`welcome`, `account`, `challenge`) creates a simulator named `JustGO verify <run-id>`, and for each case erases it, boots it, installs the app and opens the development client on the served Metro. It drives the app through the accessibility tree with `axe tap --label` or `--id`, reads Postgres through the migrator role, saves a screenshot and a masked `.ui.json` tree per step, samples the app's TCP peers with `lsof`, and deletes the simulator at the end. `proof.json` holds each case's result and the peers seen. Any peer outside loopback fails the run, except NetInfo's reachability probe, which it lists apart (#608).
4. `bin/verify stop`, then `bin/verify native clean` to remove the build and the generated `apps/mobile/ios/`.

Evidence goes to `.local/verify-justgo/<run-id>/native/<case>/`, where the run ID defaults to a UTC timestamp plus `native-<first case>`. For interactive checks, `axe describe-ui --udid <udid>` prints the same tree the drive reads, and `axe screenshot` saves the screen. Drive the visible controls, never a debug hook.

## Gotchas

- Running from a worktree: before Metro, `serve`, `drive` or the journeys, run `bin/verify worktree prepare` in the worktree. Its `pnpm install --frozen-lockfile` clones every package from the shared pnpm store, so it takes seconds and adds almost no disk. Never symlink `node_modules` from another checkout. Doctor reports a linked `node_modules` as broken. With symlinks, Metro can serve another checkout's transform, so the journey sign-in seam does not load ("Sign-in isn't configured"), or a run passes on the wrong tree. If two runs of the same check disagree, the claim is Inconclusive until you can explain the difference.
- Never verify with `pnpm run dev:web`, `dev:api` or `dev:mobile`. The saved mobile `.env` files point at hosted staging, and Expo's virtual env can prefer `.env.local` even when CLI variables override it. `serve` and `drive` replace that module with the guarded journey environment. Doctor checks the served bundle.
- `justgo_test` keeps rows from earlier runs (42 users on 2026-11-05). Compare doctor counts before and after instead of expecting zero.
- Expo logs `Unable to run simctl` when Command Line Tools are selected. Web runs ignore it. `bin/native.ts` sets `DEVELOPER_DIR` to Xcode for its own commands only, so nothing system-wide changes.
- Right after navigation, `find` in the pane can miss controls that are still rendering. Read the page again before concluding a control is absent.
- `bin/verify drive` passes its config after the wrapper's own `--config`. Playwright uses the last one, so the wrapper's guards still run.
- Web evidence does not establish native behavior. The web build uses an in-memory vault, not Keychain. A reload is not a native relaunch and does not test SQLite, Keychain or AsyncStorage durability or the OS lifecycle. Browser offline events are not NetInfo. Web toasts are Sonner, not `sonner-native`. Fonts fall back to CSS families. Modal isolation exists only in `useModalIsolation.web.ts`. Journal fault injection loads only through the web journey seam. Native has no fault switch, so storage-failure cases need lower-level tests. Browser, export and component checks also cannot establish gestures, the software keyboard, VoiceOver, native Apple or Google OAuth, hosted Auth revocation or deletion, or real CloudKit sync. Keychain tests prove JavaScript schema and error wiring only.
- Journey builds run the real Sentry SDK with a fake ingestion key and intercept hosted Sentry requests. A probe against real Sentry sends only disposable synthetic errors, with ordinary delivery disabled.
- After moving source or asset files, restart the owned Metro server with `--clear` and reload the installed development app. A separate export does not refresh that server's live module graph.
- The web export logs an expected Metro resolution warning for Sentry's optional Router-store import. Do not alias or suppress it.
- Expo SDK 58 web stacks keep inactive screens in the DOM, so a text query can match a screen the user cannot see. Assert the active screen with role and name queries, not text.
- React Native Web ignores `accessibilityState` selected and checked. Set `aria-selected` or `aria-checked` too, as `VenueTabs` and `ReflectionView` do, or role queries cannot see the state.
- `aria-*` props, `pointerEvents` and CSS-looking styles in React Native components do not make the code web-only. Do not strip them as browser leftovers.
- Install a failure route before the navigation that starts the targeted work. For a one-shot fault after sign-in, first send the old page to `about:blank` so its background requests cannot consume the fault. Wait on the intended request, not on a sleep or a longer timeout.
- A phone development server on LAN port 8081 blocks the drive's Expo port. Move the drive with `JUSTGO_JOURNEY_APP_PORT`.
- `e2e/local-sync.spec.ts`, `cleanup-isolation.spec.ts` and `network-isolation.spec.ts` test the repository and fixture safety, not UI. A native drive does not replace them.
- The Maestro flow and `test:native` were retired on November 2. Do not restore them. The native drive uses AXe instead.
- Uncached illustrations load over HTTP from Metro in a development client. Offline artwork needs a self-contained build.
- Earlier simulator drags (XcodeBuildMCP, mirrored pointer, Computer Use) did not commit native gestures. Drive the equivalent button path and leave swipe feel to a physical phone.
- Typing through the simulator's hardware keyboard shows no software keyboard, so it cannot check keyboard-open layout.
- For native transition frames, record with `xcrun simctl io <udid> recordVideo` and read the real sample timestamps.
- Moving a simulator or phone between worktrees can leave Keychain data in a newer schema, which can surface as a generic secure-storage failure. Compare the persisted schemas. Do not reset Keychain or loosen validation.
- A native drive never reuses a simulator. A Keychain item outlives an app uninstall on a simulator, so synthetic fixture sessions could leak into a later run. The drive erases its own simulator between cases and deletes it after the run. Never point it at another simulator or a phone.
- Another worktree's Metro often holds `*:8081`. Set `JUSTGO_JOURNEY_APP_PORT=8082` (or another free port) for `serve --native`, `doctor`, `native drive` and `stop` alike. The development client URL carries the port.
- The development client first shows iOS's "Open in “JustGO”?" sheet, then its own developer menu. `open()` taps `Open` and the menu's `xmark` close button. A tap right after the menu closes, or during a screen transition, can be lost, so `tap()` retries until the next screen appears. Wait for the next screen; do not add sleeps.
- React Native switches show in the AXe tree as `CheckBox` with `AXValue` `1` or `0`. The floating tab bar exposes the `Openers` and `Progress` tabs, and the Settings entry is `Link: Open Settings`.
- `pod install` fails with `Unicode Normalization not appropriate for ASCII-8BIT` under a non-UTF-8 locale. `bin/native.ts` sets `LANG=en_US.UTF-8` for it.
- Do not move or copy a `DerivedData` folder. Swift's precompiled module cache records its absolute path, and a moved cache fails with `missing required module 'SwiftShims'`. Delete it and rebuild.
- `lsof` sampling of the app's TCP peers misses connections that open and close between samples. It backs up the served-bundle check in doctor and the API's loopback binding. It does not replace them.
- Every iOS launch contacts `clients3.google.com:443`, NetInfo's default reachability probe (#608). Web uses its own origin, so web journeys never show it. Google rotates the probe's addresses and the app resolves them apart from Node, so the drive recognizes it as a Google frontend (`*.1e100.net`) on 443 and lists it under `reachabilityProbe`. That also hides any other Google HTTPS call, so read the peers. Remove the exception when #608 is fixed.
- A drive's screenshots are taken before any text is typed, and the `.ui.json` trees mask every `AXValue` longer than one character. A `failure.png` can show typed synthetic text. Keep it local.
- Transitive DOM and jsdom packages that Expo and Jest require are not removable because their names mention browsers.
