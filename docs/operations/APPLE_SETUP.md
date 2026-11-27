# Apple, Expo and Superwall setup

This page records JustGO's Apple, Expo and Superwall account facts and the owner
tasks that are still open. Other guides own the procedures:

- [JustGO Dev on a physical iPhone](DEVELOPMENT_BUILDS.md) sets up, builds and
  installs the separate development app.
- [JustGO TestFlight beta](TESTFLIGHT_BETA.md) builds and uploads store-signed
  builds and records each one.
- [Account sync setup](ACCOUNT_SYNC_SETUP.md) configures Apple and Google sign-in,
  Supabase and the CloudKit schema.

Account and outside-service changes need Anthony's go first. Anthony enters Apple
passwords and verification codes himself. Never ask for them in chat. Never put
signing keys, banking or tax values in this repository.

## Account facts

| Item                                     | Value                                                                                                                                                                                                                    | Status                                                                                                                                                                                                                                                                        |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apple Developer membership               | Individual, Youngshin Yoo. Team `NPDYTJS425`.                                                                                                                                                                            | Active. Renews September 19, 2027.                                                                                                                                                                                                                                            |
| Apple agreements                         | Developer Program License Agreement. Paid Apps agreement, signed as an individual.                                                                                                                                       | Developer agreement accepted October 25. Paid Apps agreement signed November 20, 2026.                                                                                                                                                                                        |
| Banking and tax                          | Owner only. Set up for the individual seller.                                                                                                                                                                            | Signed November 20, 2026.                                                                                                                                                                                                                                                     |
| Seller                                   | Youngshin Yoo, individual, through the paid launch. A Canadian corporation takes over after launch (Anthony, 2026-11-26).                                                                                                | Planned. Converting the membership to an organization needs the corporation and its D-U-N-S number, and can't be undone. Afterwards the Paid Apps agreement, a W-8BEN-E and the company's bank account are redone in App Store Connect, and the legal pages name the company. |
| App ID                                   | `com.anthonyyoo.justgo`, with Sign in with Apple and iCloud (CloudKit).                                                                                                                                                  | Registered. The EAS `beta` profile's `IOS_BUNDLE_IDENTIFIER`.                                                                                                                                                                                                                 |
| iCloud container                         | `iCloud.com.anthonyyoo.justgo`, assigned only to that App ID.                                                                                                                                                            | Schema deployed in Development and Production.                                                                                                                                                                                                                                |
| JustGO Dev App ID                        | `com.anthonyyoo.justgo.dev`, with container `iCloud.com.anthonyyoo.justgo.dev`.                                                                                                                                          | Configured. See [DEVELOPMENT_BUILDS.md](DEVELOPMENT_BUILDS.md). Acceptance: [#99][g99].                                                                                                                                                                                       |
| App Store Connect app                    | `6821022390`, SKU `justgo-ios`, name **JustGo: Ditch Dating Apps**.                                                                                                                                                      | Name saved October 24.                                                                                                                                                                                                                                                        |
| Expo project                             | `@anthonyyoos-team/justgo` (`53cf0560-8ab5-446a-9bc6-deb193b337b5`).                                                                                                                                                     | Owner access verified.                                                                                                                                                                                                                                                        |
| Distribution certificate                 | `GTLA7CW372`, created by EAS.                                                                                                                                                                                            | Signs every profile below.                                                                                                                                                                                                                                                    |
| Ad hoc profile, JustGO                   | EAS-managed. Holds the registered iPhone, Sign in with Apple and iCloud.                                                                                                                                                 | Regenerated when iCloud was added.                                                                                                                                                                                                                                            |
| Ad hoc profile, JustGO Dev               | `6934C4555G`.                                                                                                                                                                                                            | Active.                                                                                                                                                                                                                                                                       |
| App Store profile                        | `U362DZ236F`.                                                                                                                                                                                                            | Used for TestFlight uploads.                                                                                                                                                                                                                                                  |
| App Store Connect API key                | `UYPTP25HP4`, Developer role, assigned in EAS.                                                                                                                                                                           | Private key file deleted after import.                                                                                                                                                                                                                                        |
| Build robot                              | Expo robot `justgo-beta-builder`, Developer access.                                                                                                                                                                      | Token stored only in the protected GitHub environment `testflight-beta`.                                                                                                                                                                                                      |
| Registered devices                       | Anthony's iPhone 15 Pro.                                                                                                                                                                                                 | UDIDs stay out of committed files.                                                                                                                                                                                                                                            |
| Legal URLs                               | [Privacy](https://justgo-legal.anthonyyoo24.workers.dev/privacy/) and [Terms](https://justgo-legal.anthonyyoo24.workers.dev/terms/). Set in EAS development and preview and as the App Store Connect Privacy Policy URL. | First published October 25 on Vercel, moved to the Cloudflare Worker `justgo-legal` (#123); [TESTFLIGHT_BETA.md](TESTFLIGHT_BETA.md) holds the current version. App Privacy questionnaire is open ([#94][g94]).                                                               |
| Superwall project                        | JustGO project.                                                                                                                                                                                                          | Access not verified. Phase 16.                                                                                                                                                                                                                                                |
| Superwall iOS app and store credentials  | None yet.                                                                                                                                                                                                                | Waits on the App Store products. Phase 16.                                                                                                                                                                                                                                    |
| Subscription group, products, prices     | None yet.                                                                                                                                                                                                                | Owner decision on products and trials is pending. Phase 16.                                                                                                                                                                                                                   |
| Product, entitlement and paywall mapping | None yet.                                                                                                                                                                                                                | Waits on the agreed offer. Phase 16.                                                                                                                                                                                                                                          |
| Sandbox purchase and restore             | None yet.                                                                                                                                                                                                                | Not run. Phase 16, [#110][g110].                                                                                                                                                                                                                                              |

## What the API stores about purchases

Migration `0027_billing_tables` adds two tables in the private `justgo`
schema, `0028_billing_confirmation` adds the columns the webhook and
repair use, and `0029_billing_answer_order` adds the signing time that orders
Apple's answers. `POST /v1/billing/verifications` writes `app_store_subscriptions`,
and the Superwall webhook writes `billing_events`. They hold no receipt, signed
transaction, payload, key or secret.

- `app_store_subscriptions` has one row per Apple original transaction ID. It
  holds the owner's JustGO user ID, which is never empty, the product ID, the
  environment (`Production` or `Sandbox`), the verified expiry, the revocation
  time after a refund, the latest transaction ID and the `appAccountToken`. An
  owner reads only its own rows. A row a guest account holds is reached by
  another caller only through the one original transaction ID the API verified
  with Apple in that request. The owner changes only away from a guest account,
  deleted or not, and only in verification, never in the webhook or repair. The
  API cannot delete a row. Delete-all and account deletion keep a signed-in
  account's row bound to it, so its purchase never passes to someone else. The recovery ledger
  replays the table, so a restore keeps owner bindings and refunds.
  `checked_at` records when the webhook or repair last stored Apple's answer.
- The row keeps the newest Apple answer, whatever order answers commit in. An
  answer replaces the stored one only when its period ends later, or when it
  covers the same period and Apple signed it later (`signed_at`, from the
  transaction's `signedDate`). Apple signs each answer when it gives it, so an
  answer read before a refund and saved after it changes nothing, and a newer
  answer that shows a refund reversed restores access. The expiry never moves
  back, because Apple also signs an old transaction afresh when asked about it.
- `billing_events` holds each Superwall event ID, when it arrived, the original
  transaction ID it names and when Apple's answer for it was stored, so a
  redelivered event does nothing. The API may mark an event confirmed and change
  nothing else about it, and it can delete no event. Rows are never purged yet.
  A restore may lose recent IDs, and a redelivery then confirms the purchase
  with Apple again.

## Verifying a purchase

`POST /v1/billing/verifications` takes the transaction ID the phone got from
StoreKit and needs a JustGO bearer, from a guest account or a signed-in one
(P16-13). With no bearer it answers 401. The API asks Apple's Get Transaction
Info for it before any database transaction opens, checks the signed answer
against the pinned Apple Root CA - G3 fingerprint, and refuses a different
bundle, environment or transaction ID. It stores the row by its original
transaction ID under the bearer's account and answers with the access contract.
A revoked or expired subscription answers `unpaid`. Every row has an owner, and
the database refuses one without.

- The `appAccountToken` must be empty, name the caller, or name a guest
  account. A token that names any other account, or no account the API knows,
  answers 409.
- A row a guest account holds moves to the caller, so a guest who later signs
  in under another account keeps the purchase. A row a signed-in account holds
  stays with it, and any other caller gets 409.

The route exists only when `BILLING_ENABLED` is `true`. It is `false` by
default, and then the app stays free. With the flag on, the API refuses to start
unless every App Store Server API setting is present: `APPLE_IAP_KEY_ID`,
`APPLE_IAP_ISSUER_ID`, `APPLE_BUNDLE_ID`, `APPLE_IAP_PRIVATE_KEY` (the PKCS8
`.p8` text) and `APPLE_IAP_ENVIRONMENT` (`Production` or `Sandbox`). Keep their
values in the function secrets only. Tests use a self-made certificate chain
and a stub store from `apps/api/scripts/apple-test-store.ts`, never Apple.

## Reading access

With `BILLING_ENABLED` on, `apps/api/src/access/paid-access.ts` answers access
from the saved rows only, whatever readers the runtime passes in.

- `/v1/access` is `verified` with the row's product and expiry while the bearer
  owns an unrevoked row that has not expired, and `unpaid` otherwise. Only the
  bearer names the owner.
- An upload is eligible when its completion started before the row's expiry, or
  its revocation if earlier, so a completion made while paid still uploads after
  the subscription ends. A completion started later is refused.
- Rows belong to the owner, not to a data epoch, so delete-all keeps access.
- A guest account reads its access from `/v1/access` and the catalog from
  `/v1/challenges` with its bearer, like a signed-in account. The older guest
  routes stay: a request with no bearer carries no transaction Apple
  confirmed, so `/v1/guest/access` answers `unpaid` and `/v1/guest/challenges`
  answers 403.

## Access on the phone

The app build flag `EXPO_PUBLIC_BILLING_ENABLED` is `false` by default, and
then every guest and account may start a challenge, as today. Set it to `true`
only in a build whose API runs with `BILLING_ENABLED`. The flag only makes the
app require an API answer. Nothing on the phone can grant access.

With the flag on, `apps/mobile/src/app-support/access/paid-access.ts` keeps the
last `verified` or `unpaid` answer per owner under
`justgo:v1:<owner>:access:<kind>:<api url>`. Account erasure removes that key,
and adoption, backups and sync never copy it.

- A challenge starts only while a saved `verified` answer has not expired,
  offline too. A failed or `unavailable` check keeps the saved answer.
- The app checks on open, foreground and reconnect when the answer is missing
  or more than five minutes old. Triggers share one request, and nothing polls.
- At expiry the app refuses the start and checks online, with no grace period.
- The phone never compares the server's `checkedAt` with its own clock. Access
  lasts for `expiresAt - checkedAt` from the moment the answer arrived, so a
  phone clock behind the server still accepts a fresh answer. A clock set back
  before that moment refuses until the next check.
- A signed-out phone checks its kept collection on the guest route.

## Superwall events and repair

Superwall sends its webhooks through Svix to
`POST /v1/billing/superwall-events`. The API checks the `svix-id`,
`svix-timestamp` and `svix-signature` headers against the endpoint secret
before it reads the body, and refuses a send time more than five minutes off.
It then saves the event ID once. When the event names an App Store original
transaction ID, the API asks Apple's Get All Subscription Statuses for it with
no database transaction open and stores Apple's latest signed transaction. The
payload never grants or ends access: its type, expiry and price are ignored,
and Apple's answer wins whatever order events arrive in. A later expiry still
wins, so a stale answer never shortens access. Apple's answer reaches only a
row a purchase verification already stored. It never creates a row and never
binds or moves an owner, which the `app_store_subscriptions_confirmed_owner_fixed`
trigger enforces.

- A duplicate event ID answers 200 with `duplicate` and asks Apple nothing.
- An unsigned, stale or wrongly signed event answers 400 and saves nothing.
- When Apple or the database is down the route answers 503, the event stays
  unconfirmed, and Superwall's retry or the repair finishes it.
- An event Apple refuses (unknown or not this app's), and an event that names
  no App Store purchase, is closed and answers `ignored`.

`POST /v1/billing/repair` re-reads from Apple each subscription whose expiry
passed since its last check and each subscription an unconfirmed event names,
in batches of 25 and at most 100 stored answers or 20 seconds a run. Each row
leaves the due list in the same transaction that stores Apple's answer, so a
run that dies resumes with what is still due and repeats nothing it finished.
It answers `{ checked, failed, remaining }`, and 503 when Apple is down. The
route takes the repair secret as a bearer and nothing else.

The trigger is a Supabase Cron job (`pg_cron` with `pg_net`) that posts to the
repair route about every 15 minutes, reading the bearer from Supabase Vault. It
is a scheduled request, not an always-on worker, and nothing runs while billing
is off. The hosted cron job and the Superwall endpoint are not set up yet.

Both routes exist only when `BILLING_ENABLED` is `true`, and the API then also
refuses to start without `SUPERWALL_WEBHOOK_SECRET` (the Svix `whsec_` endpoint
secret from Superwall) and `BILLING_REPAIR_SECRET` (32 or more printable
characters the cron job sends). Keep their values in the function secrets and
Vault only. Tests sign with self-made secrets from
`apps/api/tests/billing/svix.ts` and answer from the stub store, never
Superwall or Apple.

## App Privacy answers for billing

These are the proposed App Store Connect answers that billing adds. They cover
Superwall at `superwallOnly` and the API's subscription records, as
[Billing and Superwall](../legal/DATA_INVENTORY.md#billing-and-superwall)
describes. They are not entered yet ([#94][g94]). Enter them when billing turns
on, after Anthony approves the [Privacy candidate](../legal/PRIVACY_POLICY_BILLING_CANDIDATE.md) `privacy-billing-candidate`.

| Data type                        | Purposes                        | Linked | Tracking | Why                                                                                                                                       |
| -------------------------------- | ------------------------------- | ------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Purchases → Purchase History     | App Functionality and Analytics | Yes    | No       | Apple and Superwall report each purchase, renewal and refund. The API unlocks access from it, and Superwall measures the paywall with it. |
| Usage Data → Product Interaction | App Functionality and Analytics | Yes    | No       | Superwall records paywall opens, closes, purchases and restores to show the paywall and compare its versions.                             |
| Identifiers → Device ID          | Add Analytics                   | Yes    | No       | Superwall receives the identifier for vendor and its own device ID with the paywall events.                                               |
| Identifiers → User ID            | Keep the current answer         | Yes    | No       | Superwall receives the JustGO owner ID, a guest's server account included.                                                                |

Keep **Data used to track you** empty and add no App Tracking Transparency
prompt while Superwall's MMP install attribution, Apple Search Ads attribution
and Google Ads and Meta conversion integrations stay off. Turning one on changes
these answers to tracking. SuperwallKit's own privacy manifest declares only
Purchase History for App Functionality, not linked. The answers above are wider,
because the app links the data to its owner and uses it to measure the paywall.
When billing turns on, add Purchase History and the Analytics purposes to
`ios.privacyManifests` in `apps/mobile/app.config.ts`, which lists the types the
app itself collects.

## Paywall legal links

Apple requires an app with an auto-renewing subscription to link its Terms of
Use (EULA) and Privacy Policy in the app and in the App Store listing. JustGO
uses Apple's standard EULA, which the [Terms](https://justgo-legal.anthonyyoo24.workers.dev/terms/)
already name.

| Link           | Address                                                           |
| -------------- | ----------------------------------------------------------------- |
| Terms of Use   | https://www.apple.com/legal/internet-services/itunes/dev/stdeula/ |
| Privacy Policy | https://justgo-legal.anthonyyoo24.workers.dev/privacy/            |

Anthony sets both on each paywall in the Superwall editor, and adds the Terms of
Use link to the App Store description, because the app uses the standard EULA
rather than a custom one. The Privacy Policy URL is already saved in App Store
Connect. The paywall must keep showing the price, the period and how to cancel
next to the links.

## Superwall erasure on account deletion

After account deletion commits, the API asks Superwall to erase that owner
with `POST https://api.superwall.com/v2/applications/<application id>/user_erasures`,
whose `app_user_id` is the JustGO owner ID the phone identifies with. It runs
with no owner transaction open and before the Auth user deletion, through
`outboundFetch()`. It sends `acknowledge_active_subscriptions: true`, because
deleting the account never cancels the App Store subscription and the delete
screens say so. Superwall holds the request 25 days before it erases, and a
repeat returns the request it already scheduled. The erasure is best effort: a
refusal, a timeout or an outage still returns the deletion receipt, and only a
replayed deletion asks again. Nothing from Superwall's answer reaches a
response or a log.

With `BILLING_ENABLED` on, the API refuses to start without
`SUPERWALL_API_KEY` (a Superwall API key with the `app_users:erase` scope, 16 to
512 printable characters) and `SUPERWALL_APPLICATION_ID` (the numeric
application ID). Keep the key in the function secrets only. Tests answer from a
fake transport, never Superwall.

## Owner tasks still open

- After the paid launch, move the seller to the Canadian corporation in a quiet
  week. Before converting, ask Apple Developer Support whether the Small Business
  Program carries over and whether sales pause until the company signs the Paid
  Apps agreement.
- In Phase 16, generate the in-app purchase key, connect the iOS app in Superwall,
  create the subscription group and products, and map them to entitlements and
  the paywall. Keep these credentials out of docs and mobile source. Prepared
  billing code does not authorize this setup.
- Before billing turns on: approve and publish the [Privacy candidate](../legal/PRIVACY_POLICY_BILLING_CANDIDATE.md)
  `privacy-billing-candidate` through [the approval steps](../legal/APPROVALS.md#recording-an-approval),
  accept [Superwall's DPA](https://superwall.com/legal/dpa), keep the Superwall
  integrations in [Billing and Superwall](../legal/DATA_INVENTORY.md#billing-and-superwall)
  off, set the [paywall legal links](#paywall-legal-links) and enter the
  [App Privacy answers for billing](#app-privacy-answers-for-billing).
- Pick the external beta cohort and dates ([#97][g97]).
- For the paid launch ([#107][g107], [#110][g110]), complete App Store metadata,
  current screenshots, the icon, age and content declarations, the support URL,
  subscription details and reviewer notes that explain no-signup access. Submit
  the first subscription with the app version when Apple requires it.
- After release, verify the public listing and purchase and restore. Then complete
  the hackathon submission under the event's current rules. Check those rules
  before assuming that later app updates count toward judging.

## Owner phone acceptance on record

- Phase 08, reported October 16 and recorded at closeout October 17: Anthony
  reported completing the required physical-iPhone checks, including haptics and
  account deletion.
- October 23, SDK 58 upgrade smoke on build `e9a503b3`: Anthony confirmed Home
  with the existing account and Progress history, day-sheet and editor opening
  and closing, and the expected iCloud status in Settings.
- October 22, build `1a1174d6`: a full iCloud showed the iCloud-full message.
- October 23, build `b4da28da`: iCloud sync on matched four challenge and
  journal entry pairs; off kept a fifth on the phone only; re-enabling caught up
  all five, which still matched after force-quit and reopen.

## Open gates from earlier phone testing

Each gate has an issue. Single-phone results do not close them.

- Two-phone iCloud sync, restore and Apple-account change: [#82][g82].
- External iCloud deletion keeps phone entries: [#83][g83].
- Apple and Google sign-in matrix: [#81][g81].
- Offline launch, save and reconnect: [#79][g79].
- Files download, import and deletion cleanup: [#84][g84].
- Haptics recheck on the signed beta build: [#88][g88].
- Settings rating and social rows, once their destinations exist: [#111][g111].

## Add an iPhone

Follow these steps when a new phone needs ad hoc builds. To install JustGO Dev on
a phone that is already registered, use [DEVELOPMENT_BUILDS.md](DEVELOPMENT_BUILDS.md).

1. Anthony connects and unlocks the phone, taps **Trust This Computer** and enters
   the passcode.
2. With Anthony's permission, register the phone in Apple Developer. Keep its UDID
   in ignored `.local/` files only.
3. Anthony runs `pnpm dlx eas-cli@25.3.0 device:create` from `apps/mobile`, chooses
   `anthonyyoos-team`, signs in to Apple privately and picks the registered phone
   under **Developer Portal**.
4. Regenerate the ad hoc profile of each app the phone should run, and keep the
   existing distribution certificate. For JustGO Dev, use step 5 of its one-time
   configuration. The phone runs only builds signed after this step.
5. On the phone, enable Developer Mode and restart, as
   [Expo's Developer Mode guide](https://docs.expo.dev/guides/ios-developer-mode/)
   describes. `xcrun devicectl device info details` shows the current state.
   `devicectl list devices` can still report it as disabled for a while.

## Native build rules

- Native modules, entitlements, capabilities and SDK upgrades need a new signed
  build. An OTA update or a JavaScript export cannot add them. An API URL change
  ships through JavaScript.
- Ad hoc and store builds use Production CloudKit. A build signed locally with
  Xcode development signing needs `ICLOUD_CONTAINER_ENVIRONMENT=Development`. The
  two environments hold separate records.
- The last same-identifier development build is
  [e9a503b3](https://expo.dev/accounts/anthonyyoos-team/projects/justgo/builds/e9a503b3-d1d9-4e69-abdf-aa7630b1888e)
  (SDK 58, October 23). It carries the CloudKit configuration and the
  `readRetainingLocal` bridge. Binaries from before SDK 58 cannot load the current
  runtime. New development testing uses JustGO Dev.
- EAS builds, signs and uploads. It does not replace Apple membership or submit
  the app for App Review. Apple's requirements and review times change, so
  recheck them at each step. See [Expo iOS submission](https://docs.expo.dev/submit/ios/),
  [Apple enrollment](https://developer.apple.com/programs/enroll/) and
  [first in-app purchase submission](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-in-app-purchase).

[g79]: https://github.com/anthonyyoo24/justgo/issues/79
[g81]: https://github.com/anthonyyoo24/justgo/issues/81
[g82]: https://github.com/anthonyyoo24/justgo/issues/82
[g83]: https://github.com/anthonyyoo24/justgo/issues/83
[g84]: https://github.com/anthonyyoo24/justgo/issues/84
[g88]: https://github.com/anthonyyoo24/justgo/issues/88
[g94]: https://github.com/anthonyyoo24/justgo/issues/94
[g97]: https://github.com/anthonyyoo24/justgo/issues/97
[g99]: https://github.com/anthonyyoo24/justgo/issues/99
[g107]: https://github.com/anthonyyoo24/justgo/issues/107
[g110]: https://github.com/anthonyyoo24/justgo/issues/110
[g111]: https://github.com/anthonyyoo24/justgo/issues/111
