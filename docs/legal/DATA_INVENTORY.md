# JustGO data inventory

The revised Phase 13 implementation was technically reconciled October 21, 2026. [APPROVALS.md](APPROVALS.md) lists the approved Privacy Policy and Terms versions and where they are published. Publishing the public documents does not establish private-journal provider suitability or extended signed-device acceptance. [`gate` issues](https://github.com/anthonyyoo24/justgo/issues?q=label%3Agate) track those.

The candidate offers:

- durable phone journals without server account creation, while billing is off. With billing on, each guest also gets an anonymous server account that holds no journal ([guest server accounts](#guest-server-accounts));
- optional managed Apple or Google sign-in with private synchronization of account history and journals;
- a separate, off-by-default private CloudKit choice;
- one Data screen for Export data, Import data and Delete all my data.

Every sign-in adopts the phone's current journal, guest or another account's, into the account that signs in, after the cloud-storage disclosure and without a separate merge choice ([one journal per phone](../implementation-plan/one-person-phone.md)). The phone retires the source collection only after the copy saves. The previous account's server data and iCloud copy stay with that account. A delete-all from another device that the phone has not received yet does not stop the copy, so those local entries are copied too. Entries the target account already deleted are skipped. Deck and venue preferences stay on the phone. Signing out keeps the same journal visible and editable. Returning to the same account synchronizes later edits. Product analytics remains disabled. Paid billing is built behind flags that stay off, and [Billing and Superwall](#billing-and-superwall) records what it will process. Build 4 keeps app reporting off. The reviewed `beta-diagnostics` build 5 is signed, uploaded and in Testing for the existing owner group, and the matching sanitized API reporter is deployed. Exact source-map and native symbols match provider storage. Evidence for the native final envelope and cache, and for live deployed fault delivery, remains open. No legal-view or agreement receipts and no per-account document-version gates are restored.

## Operator and intended audience

| Item                        | Current decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Operator                    | Youngshin Yoo, acting personally, Ontario, Canada. Operator confirmed October 9. Province confirmed during Phase 12.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Privacy and support contact | anthonyyoo24@gmail.com, selected by the owner as the temporary contact.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Intended distribution       | The initial App Store release excludes EU countries, Norway, Iceland and Liechtenstein (October 20 directions). On November 17, 2026, Anthony added the UK, with its privacy items open in [#541](https://github.com/anthonyyoo24/justgo/issues/541). The same day he also excluded China mainland, which needs an ICP filing JustGO lacks, and Russia. On November 18, 2026, he narrowed availability to the US, Canada, the UK and Australia, the four storefronts with a regional assessment, and App Store Connect showed 4 available and 171 not ([#108](https://github.com/anthonyyoo24/justgo/issues/108)). |
| Intended minimum age        | 18. The October 20 review keeps the wording without new collection of birth dates or IDs. The actual App Store questionnaire and the higher override remain Phase 14 work.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Public contact address      | Not supplied. Review applicable address and representative requirements for the intended regions. Do not assume that a home address must be published.                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

Guest identifiers stay local until the user selects cloud synchronization or runs an explicit file operation. Managed account and provider identifiers are persistent and linked to account data. Optional sign-in is not anonymous collection. The Terms & Privacy page shows readable notices. It records no views or acceptance and requires no per-account document-version checks.

## Candidate data handling

Settings → Account & data links to **Account** and **Data** and has no separate journal backup or recovery actions.

- **Account** contains Apple and Google login-method switches with provider logos and verified connection state, Log out and a red Delete account. Linking and unlinking refresh verified provider identities, preserve the owner and protect the final usable method. No View guest data row or separate signed-in status paragraph remains.
- **Data** contains iCloud Sync, Export data and Import data with matching up and down tray icons, import preview and confirmation, and Delete all my data.

Both deletion actions use the existing confirmation modal with distinct wording and retry state. Essential local navigation to history, account and data does not depend on fresh paid challenge admission. Cloud operations still require authorization and connectivity.

Download produces the versioned `justgo-data` ZIP. It contains:

- the selected owner and owner kind;
- the export time;
- the complete captured history of accepted completions, plus pending accepted completions;
- all current and preserved alternative journal entries, with historical context;
- the requested Reduce Motion and Haptics preferences.

It excludes credentials, sessions, raw queues, replication operations, aggregate rep and streak state, and unsaved drafts. A signed-in download requires a successful synchronization first. Guest and signed-out downloads are phone snapshots, and the signed-out cloud limitations are disclosed. The file is readable and is not encrypted with an app password. Files and share destinations, including iCloud Drive, are user-controlled and separate from CloudKit and system backup.

Before preview and explicit confirmation, Import validates the bounded ZIP and its schema, CRC, version, ownership, IDs, relationships, dates and context. Import needs no sign-in. Any valid file, guest or from any account, is rebound to the phone's current collection. A signed-out import into an account collection uploads when that account signs back in, or moves with the collection into another account that signs in. Stable completion IDs reconcile without duplicate credit, and existing journal versions that differ stay preserved. A preference import succeeds only after a durable readback. The file is not authentication. Validated imported records may be sent to the signed-in account, to the next account that signs in, or to the enabled iCloud copy. Supported older journal-only files are identified as partial backups. App-owned temporary files are removed after an operation, cancellation or failure. After an interrupted process, they are removed before the next operation. Owned deletion also removes them. User-saved copies remain external.

| Data                                                                                          | Purpose                                                           | Location and recipients                                                                                                      | Retention / boundary                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Guest collection UUID                                                                         | Durable phone ownership without signup                            | Installation metadata and owner-bound SQLite and AsyncStorage. Private CloudKit only if enabled.                             | No guest server account while billing is off. With billing on, see [guest server accounts](#guest-server-accounts). Disclosed sign-in adopts the phone's entries automatically. Durable pending, copied and consumed states preserve the source until target acceptance and retirement. There is no guest selector.                                                                                             |
| Canonical account, provider subject, app device and live session IDs                          | Authentication, account mapping and isolation                     | Supabase Auth, private API and PostgreSQL, and nonsecret phone metadata                                                      | Canonical ownership comes from the verified provider subject. Email, file or account IDs supplied by a client are not proof.                                                                                                                                                                                                                                                                                    |
| Provider tokens and PKCE verifier                                                             | Managed authentication                                            | Native OS-backed `WHEN_UNLOCKED_THIS_DEVICE_ONLY` SecureStore. Tab sessionStorage in the web adapter. Bearer JWT over HTTPS. | Chunked, bounded, atomic token writes. No raw token in AsyncStorage, logs or downloads. Logout revokes the app session, then clears SDK state. Actual signed-device protection remains open.                                                                                                                                                                                                                    |
| Provider-supplied email and basic profile                                                     | Provider sign-in                                                  | Apple or Google, and Supabase Auth, according to the supplied token and profile                                              | The app requests no Apple name or email scope. Google/provider tokens may still supply profile data. No application authorization by email. Verify actual provider configuration and profile retention.                                                                                                                                                                                                         |
| Older selected Keychain proof                                                                 | Authenticated upgrade linking only                                | Existing secure vault. The exact proof is sent to the managed exchange.                                                      | Hidden renewal and recovery only. No new key or code UI, and no automatic bootstrap. A successful link revokes old proofs, and a durable marker prevents reuse. Pending deletion proofs stay retryable.                                                                                                                                                                                                         |
| Completed opener or logged approach, its opening words, venue, start, zones, date and context | History, reps and idempotent restore                              | Owner-bound local store, signed-in API and PostgreSQL, and optional private CloudKit                                         | Immutable completion ID. No duplicate imported reps. The selected venue is not GPS. A logged approach keeps the words the person typed for how they opened, up to 200 characters, as its completion text, which travels with the completion everywhere it goes, including exports. The completion API still excludes journal fields. Dedicated owner-authorized journal sync carries writing.                   |
| Saved feeling and text, versions, parent IDs and historical context                           | Private journal display, conflict preservation and sync           | SQLite (IndexedDB in development web), optional signed-in JustGO cloud and optional private CloudKit                         | Disclosed sign-in adopts the phone's current writing, including a signed-out account's local copy. Logout retains the same editable journal. Local commit precedes sync. No end-to-end encryption claim.                                                                                                                                                                                                        |
| Manual ZIP and selected import file                                                           | User-requested portable backup and recovery                       | App temporary files plus the chosen Files or share destination                                                               | Readable snapshot. No credential reconstruction. Import needs no sign-in and adds any valid file to the phone's current collection. Explicit import may synchronize. Copies at external destinations need separate removal.                                                                                                                                                                                     |
| Earlier server reflection columns and PATCH receipts                                          | Retired data model                                                | Forward reset migration and approved rollout only                                                                            | No Recover earlier journal UI or legacy download endpoint. The owner reset request covers old server entries only. Phone journals are preserved. Provider-copy expiry and actual hosted reset evidence remain separate gates.                                                                                                                                                                                   |
| Completion and sync queues and replication metadata                                           | Reliable retries and conflict convergence                         | Owner-bound local storage and private server journal versions                                                                | Not exported or imported as queues. Account and deletion-generation fences stop stale work. No user-content analytics or diagnostic delivery.                                                                                                                                                                                                                                                                   |
| Data deletion epoch, iCloud association and generation, and closure state                     | Avoid stale resurrection. Allow explicit validated restore.       | Owner-bound phone and cloud metadata and previously associated app-managed private CloudKit copies                           | Delete all retains identity and fences old devices. Delete account closes associated iCloud account collections and revokes sessions. Sync OFF does not waive cleanup. Unavailable associated Apple accounts leave durable pending work. Actual device propagation requires acceptance.                                                                                                                         |
| Catalog and deck preferences, bounded reads and quarantined old state                         | Browsing and recovery of unreadable local state                   | Owner-bound AsyncStorage and memory                                                                                          | Cached history is not proof of full cloud completeness. Preserve local writing before retirement. Do not silently replace unreadable state.                                                                                                                                                                                                                                                                     |
| Unfinished timer and unsaved input                                                            | Current interaction                                               | App memory                                                                                                                   | Not in download or synchronization. Process and account changes discard unfinished state.                                                                                                                                                                                                                                                                                                                       |
| Requested Reduce Motion and Haptics                                                           | Accessibility and touch preferences                               | Installation AsyncStorage, included in the requested ZIP                                                                     | The system motion setting takes priority. No automatic preference sync to the account or analytics. Import checks durable persistence.                                                                                                                                                                                                                                                                          |
| Minimal deletion and revocation identifiers and digests                                       | Prevent replay and resurrection. Durable deletion retry.          | Restricted API and PostgreSQL security records                                                                               | No journal, feelings or challenge history. Pseudonymous identifiers are retained. The new managed Auth mapping and security markers require proportionality review.                                                                                                                                                                                                                                             |
| Safe request IDs and codes, protected address hashes                                          | Operation and abuse prevention                                    | App and provider infrastructure and restricted server buckets                                                                | Application serializers exclude bodies, credentials, raw URLs and journal content. Infrastructure metadata and retention are separately reviewed.                                                                                                                                                                                                                                                               |
| Legal-page request, browser and connection information                                        | Serve the public Privacy and Terms pages and operate the host     | Assets-only Cloudflare Worker `justgo-legal`, and the old Vercel static project for builds that embed its links              | The host receives ordinary visitor connection metadata. The Worker runs no script and keeps its invocation logs off. JustGO adds no website analytics, tracking cookies, browser scripts or external assets. This processing is separate from authenticated journal API processing.                                                                                                                             |
| Apple subscription records                                                                    | Unlock paid access, honor refunds, keep a purchase with one owner | Apple, the private API and PostgreSQL (`app_store_subscriptions`, `billing_events`)                                          | Kept after the subscription ends and after Delete all or Delete account, bound to its owner, with no receipt, payload or journal content. The runtime cannot delete them. Inactive until billing turns on. [What the API stores](../operations/APPLE_SETUP.md#what-the-api-stores-about-purchases).                                                                                                             |
| Superwall purchase, identifier, device and paywall-event data                                 | Show the paywall, record purchases, measure the paywall           | Superwall, as processor, from the SDK at `superwallOnly` and from Apple through Superwall's App Store connection             | Until JustGO asks Superwall to delete the user, then about 25 days, keeping de-identified revenue amounts and dates. No journal, feelings, email or tokens. Inactive until billing turns on. [Billing and Superwall](#billing-and-superwall).                                                                                                                                                                   |
| Trial reminder: its date, owner ID, the notification permission and whether the app asked     | Remind an annual-trial user 2 days before the trial ends          | On the phone only: iOS holds the scheduled local notification, and installation AsyncStorage keeps whether the app asked     | Replaced or cancelled when the trial ends, converts, stops renewing, changes plan or the account changes. No push token, server or provider. Inactive until billing turns on. [Trial reminder](#trial-reminder).                                                                                                                                                                                                |
| API request, connection and function-log data                                                 | Serve the API and operate the host                                | Supabase Edge Function `api` and its function logs                                                                           | From build 8, which sends `x-region: us-east-1`, the function runs beside the database in us-east-1 (Virginia, United States). Build 7 and earlier reach the Canada project, whose function runs in the region closest to each request. Logs record method, path, status and timing, not bodies, tokens or writing (P15-2 lane 5, P15-9 lane 9). Move: [Phase 15A](../implementation-plan/supabase-us-move.md). |

Evidence: [managed controller](../../apps/mobile/src/app-support/identity/auth/managed-controller.ts), [secure storage](../../apps/mobile/src/platform/auth/secure-storage.ts), [journal](../../apps/mobile/src/data/journal/storage.ts), [backup format](../../apps/mobile/src/data/backup/data-backup.ts), [download collector](../../apps/mobile/src/features/settings/export/data-export.ts), [cloud coordination](../../apps/mobile/src/data/cloud/), [CloudKit module](../../apps/mobile/modules/justgo-icloud/), [managed API](../../apps/api/src/identity/managed-routes.ts) and [data sync](../../apps/api/src/data-sync/). These are candidate implementation paths, not hosted or native acceptance.

**Deletion:** Delete all my data removes the selected journal's saved completions and writing from the phone, signed-in JustGO cloud and previously associated app-managed iCloud copies while retaining account identity and login methods. Account-owned deletion requires sign-in. A guest journal with no associated cloud copy can be deleted locally and offline. Durable handling of intent, epoch and generation supports retry and prevents stale automatic re-upload. Delete account additionally revokes sessions, closes the canonical owner, hard-deletes the managed Auth user through retryable server cleanup, permanently closes and purges associated iCloud account collections and clears matching phone credentials. Previously associated iCloud copies still require cleanup when Sync is OFF. Unavailable associated Apple accounts leave cleanup durably pending rather than reporting success. Completed guest-source adoption cannot later resurrect the retired source. Neither action deletes the Apple or Google account or cancels a subscription. User-saved files remain. Disconnected devices are not immediately erased. Retained minimal security ledgers must be applied before reopening an older restored database.

**Device protection:** OS-backed token storage and iOS Data Protection are the baseline, not evidence of a completed device audit. On the signed iPhone, verify:

- actual SQLite, WAL, SHM and temporary-file protection;
- lock behavior;
- backup inclusion and exclusion;
- Keychain token failure and retry;
- Files save, pick, cancel and cleanup;
- Apple and Google native sign-in;
- CloudKit provisioning, account changes, conflicts, quota and purge;
- relaunch.

No additional app encryption or end-to-end encryption guarantee is made.

## Services and planned additions

| Service                                                   | Candidate role and open gate                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Vercel                                                    | Holds no account or journal data. The paused API project handled completion and journal content until November 13, 2026, and the builds that called it expired that day. The Hobby project `justgo-legal` keeps serving the legal pages only for builds that embed its links, and retires once they expire (#123). Model-training sharing is off for the JustGO API and legal projects. Do not contact Vercel. Anthony declined to send the prepared privacy inquiry on October 20 and October 27, 2026.                                                                                                                                                                                                                                                                                   |
| Cloudflare R2 and backup clock Worker                     | Encrypted recovery copies and their backup clock, on Youngshin Yoo's personal account (Workers Free). The API Worker and Hyperdrive were deleted on November 13, 2026. [Provider agreements](#provider-agreements) records the November 1 acceptance. Reassess if the terms or processing change, including a move into HIPAA-regulated services. Do not contact Cloudflare without a new instruction from Anthony.                                                                                                                                                                                                                                                                                                                                                                        |
| Supabase PostgreSQL and Auth                              | Private storage of accounts, completions and journals, managed processing of provider identities, sessions and profiles, and the API on the Edge Function `api`, which handles signed-in journal requests. The staging project and provider configuration are recorded. From build 8 the database, Auth and the function run in us-east-1 (Virginia, United States), and the Privacy Policy published with build 8 discloses U.S. storage and U.S. lawful access ([Phase 15A](../implementation-plan/supabase-us-move.md)). Build 7, the last build on the Canada project, expired and that project was deleted on November 16, 2026 (US-10). The current paid-production configuration, backup expiry, profile retention and full managed-user deletion acceptance remain separate gates. |
| Apple sign-in, SecureStore and private CloudKit           | Native identity, OS-protected tokens and a separate, off-by-default private iCloud sync. Build 5's signed identity and Production CloudKit entitlements were inspected. The extended matrix for device, secure-session and data-safety checks remains unverified. iCloud Drive downloads and system backups are separate.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Google sign-in                                            | The free, original native Google SDK's ID token is exchanged through Supabase Auth. The web uses a PKCE callback adapter. Verify exact audiences, the URL scheme, refreshed provider identities, linking, unlinking and final-method protection, revocation and actual device cancellation. The paid universal SDK was not selected. Skip nonce checks is on for Google only, under the owner's [accepted exception](../operations/ACCOUNT_SYNC_SETUP.md#accepted-security-exceptions).                                                                                                                                                                                                                                                                                                    |
| Gmail and chosen mail/file providers                      | User-composed support and suggestion messages, and explicit destinations for saved or shared files. No automatic journal or credential attachments. The [support procedure](../operations/SUPPORT.md) applies the twelve-month rule. It has not yet run in the real inbox.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Sentry / PostHog                                          | Minimal app and server error reporting is owner-authorized under the published October 27 policy. Build 5 enables app reporting and the API reporter is deployed. Build 4 remains reporting-off. Sentry uptime and email alerts and exact symbol matches are verified. Product analytics stays disabled. Native payload, cache and symbolication acceptance, and deployed fault-to-event acceptance, remain unverified. The owner skipped the deliberate crash exercise.                                                                                                                                                                                                                                                                                                                   |
| Apple purchases / Superwall / QStash                      | Apple sells and verifies subscriptions, and the API stores the result. Superwall shows the paywall and records purchases at `superwallOnly`. The [Privacy candidate](PRIVACY_POLICY_BILLING_CANDIDATE.md) `privacy-billing-candidate` names Superwall and awaits Anthony's review. No paid processing is active, and QStash is not used. [Billing and Superwall](#billing-and-superwall) holds the conditions before billing turns on.                                                                                                                                                                                                                                                                                                                                                     |
| AI, Android release, push notifications, custom dictation | Outside this release scope. No journal-to-AI processing is approved.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

### Provider agreements

- **Vercel.** Its Terms (§11.1) incorporate the DPA, but the DPA's processor
  terms cover only Pro and Enterprise customers. The JustGO team is on Hobby, so
  no processor agreement is established for the API or legal projects. DPA
  Schedule 1 §6.1 restricts sensitive customer data, and buying Pro alone does
  not lift that restriction. Hobby permits only personal, non-commercial use, and
  no published exception covers the free beta of a paid app. Do not admit real
  users while Vercel carries journal traffic on an assumed answer. The API
  project was paused and the builds that called it expired on November 13,
  2026, so Vercel no longer handles journal data. Because Hobby bars commercial
  use, Anthony moved the legal pages to a Cloudflare Worker on November 16, 2026
  ([#123](https://github.com/anthonyyoo24/justgo/issues/123)). The old legal
  project stays only until the builds that embed its links expire. The model-training
  opt-out covers the JustGO projects only. The team-level setting was left
  unchanged.
- **Supabase.** Its Terms (§7(b)) incorporate the DPA dated August 1, 2026, which
  has no Free-plan exclusion. It covers the Edge Functions API as well as the
  database and Auth. Accepting the agreement counts as signing the
  applicable SCCs (DPA §12.2), so a missing separate signature is not a gap. DPA
  §4 allows sensitive data only with lawful handling, notice and any required
  explicit consent, and the current sign-in notice is not shown to meet that bar
  ([#95](https://github.com/anthonyyoo24/justgo/issues/95)). HIPAA protected
  health information would need a separate BAA. An ordinary consumer journal is
  not HIPAA data by default. Database placement in us-east-1 does not keep all
  processing in the United States, because support, network and recovery copies
  have their own scope.
- **Cloudflare.** On November 1, 2026 (America/Toronto), Anthony accepted the
  existing personal account (customer Youngshin Yoo), Canadian coverage under DPA
  v6.4 and the private-consumer-journal assessment, including its residual
  contractual interpretation. The [Self-Serve Subscription Agreement](https://www.cloudflare.com/terms/)
  permits a personal counterparty. On October 30, 2026, the signed-in account's
  **Manage account → Configurations → Preferences → Data processing addendum**
  section stated that the DPA is incorporated into that agreement, linked
  [DPA v6.4](https://www.cloudflare.com/cloudflare-customer-dpa/) (effective
  April 3, 2026) and showed no separate acceptance action. That is incorporation,
  not a separate signature. DPA §9.1 gives its processing terms priority over
  conflicting main terms, and with actual incorporation that supports the
  Canadian/PIPEDA reading. The [Developer Platform terms](https://www.cloudflare.com/service-specific-terms-developer-platform/)
  cover Workers and R2. Section 8(c)'s sensitive-disclosure wording, read with
  Cloudflare's [abuse approach](https://www.cloudflare.com/trust-hub/abuse-approach/),
  finds no blanket prohibition on lawful, authorized private journal sync and
  encrypted recovery storage. That is an interpretation, not an express safe
  harbor. SSA §2.2.1(i) restricts HIPAA protected health information, and the
  consumer app is assessed as a personal-use app, not a regulated healthcare
  service. No provider confirmation, negotiated exception or new agreement is
  claimed, and Cloudflare was not contacted. Reassess if the terms or the
  processing change. Since November 13, 2026, Cloudflare holds only the backup
  clock Worker and the encrypted R2 copies, and since November 16, 2026, the
  assets-only `justgo-legal` Worker that serves the public legal pages. The
  agreement has no personal or non-commercial limit on free services, and
  static-asset requests are free.

- **Superwall.** Its [DPA](https://superwall.com/legal/dpa) makes the customer
  the controller and Superwall the processor, with EU Standard Contractual
  Clauses and CCPA service-provider terms. Its subprocessors are listed at
  [superwall.com/legal/subprocessors](https://superwall.com/legal/subprocessors).
  Nobody has accepted or signed it for JustGO, and accepting it is Anthony's
  step before billing turns on. Read it on the date of acceptance and record that
  date here.

These provider facts do not establish a current production configuration. They do not authorize contact, upgrades, agreement acceptance, rollout or publication. JustGO's project-specific model-training opt-out was verified earlier. Do not treat it as proof of every provider payload and system-data exclusion.

## Billing and Superwall

Phase 16 adds paid subscriptions. The Phase 16 plan sets Superwall's
`superwallOnly` event tracking ([P16-7](../implementation-plan/phase-16-billing.md#install-superwall-in-the-app-p16-7)). The SDK lives only
in `apps/mobile/src/app-support/billing`, configured with
`eventTrackingBehavior: 'superwallOnly'`, which `superwall.test.ts` pins, and
`justgo/import-boundaries` keeps `expo-superwall` there. It stays off until the
billing flag turns on.

**What Superwall receives.** At `superwallOnly`, SuperwallKit 4.18.3 (through
`expo-superwall` 1.8.0) drops trigger-fire events, user attributes and app
`track` calls, and still sends its own events:

- the app user ID: the JustGO owner ID after `identify(ownerId)`, for an
  account or a guest's server account. Superwall's random alias stays only
  until a guest's server account exists and after logout, which calls `reset()`
  because a signed-out phone gets no guest account;
- device fields: Superwall's device ID, the identifier for vendor, model, OS and
  app versions, bundle ID, install date, locale, language, region, currency,
  time zone, radio type, interface style, font size, low-power mode and Apple Pay
  availability, plus the connecting IP address;
- subscription state: entitlements, active products, customer info and
  transactions, and paywall view counts;
- paywall and purchase events: open, close, decline, purchase and restore start,
  success and failure, and SDK lifecycle events such as app open and session
  start;
- from Apple, through Superwall's App Store connection, renewals, cancellations
  and refunds for the app's products.

The app passes no journal text, feelings, reflections, email or tokens to
Superwall. The SDK's own privacy manifest declares only purchase history, for app
functionality, not linked and not tracking. JustGO's App Privacy answers still
count the data as linked, because the owner ID is attached.

**No tracking, and the dashboard settings that keep it so.** The SDK sends more
when the Superwall dashboard turns on features the app code does not control.
Keep these off while the Privacy Policy says "we don't share it with ad
networks":

- MMP install attribution (`/api/match`), which posts a device fingerprint and,
  with App Tracking Transparency allowed, the IDFA;
- Apple Search Ads attribution, which posts the AdServices token;
- the Google Ads and Meta conversion integrations. The SDK's `adConsent` option
  defaults to granted, so turning one on would send conversions without a prompt.

Turning any of them on makes Superwall data "used for tracking" in the App
Privacy answers, needs the App Tracking Transparency prompt and changes the
Privacy Policy.

**Retention and deletion.** Superwall keeps data while JustGO uses it. Its
[user deletion](https://superwall.com/docs/dashboard/guides/delete-user-data),
by dashboard or API, holds a request for about 25 days, then deletes the user's
events, attributes, aliases and subscription records. It keeps some purchase
records, such as revenue amounts and dates, with the user ID, device IDs, attributes, IP addresses and user agents
removed; its page lists what it keeps. Deletion does not cancel an App Store subscription. P16-11 makes Delete
account ask Superwall to delete that owner, and the Privacy candidate says so,
so the candidate publishes only after P16-11 lands. A guest's Delete all my data
calls `DELETE /v1/account` with the guest bearer, so the same erasure runs for
its server account. A random alias that was never identified, from a guest with
no server account yet or a signed-out phone, has no owner ID to delete by, so it
stays until Superwall's own retention ends or the user writes in. Superwall's
compliance contact is compliance@superwall.com.

**Guest server accounts.** With billing on, Continue makes an anonymous
Supabase user and a JustGO guest account in the background
([P16-13](../implementation-plan/phase-16-billing.md) in #580, P16-14 in #585),
so a guest's purchase, access check and catalog download have an owner. The
account holds a `users` row, its `managed_auth_accounts` mapping with
`guest = true`, its app sessions with the device ID, and any subscription rows.
The anonymous Auth user has no email or identity. The guest bearer reaches only
`/v1/access`, `/v1/challenges`, `POST /v1/billing/verifications`, the session
routes and `DELETE /v1/account`, so the guest's journal, history and completions
stay on the phone. An Apple or Google sign-in links to the same Auth user, keeps
the account ID and subscription and ends the guest flag. When the provider
already has an account, the phone signs in to it, and the guest's subscription
moves to that account when it is verified again. The guest account it leaves
behind stays until the abandoned-guest cleanup (P16-15, #582, still open) and its
schedule (gate #581) remove it, so the candidate gives no period for it.
A guest's Delete all my data deletes the guest account, its Auth user and its
Superwall data, then makes a new one. With billing off, none of this runs.

**Trial reminder.** With billing on, an account or guest on the annual plan's
free trial gets one local notification 2 days before the trial ends
([P16-17](../implementation-plan/phase-16-billing.md#remind-before-the-trial-ends-p16-17)).
`expo-notifications` schedules it on the phone with no remote notifications
entitlement, so there is no push token, no APNs registration and no server or
provider involved. The notification carries a fixed title and body, and its
data holds the owner ID and reminder time only so the phone can tell whether to
keep it. Nothing about the reminder or the permission answer leaves the phone,
so the App Privacy answers do not change. The app asks for notification
permission only while such a trial is active, after a sheet explains the
reminder, and asks once. Not now ends the question on this phone for good, and
iOS is never asked. An iOS refusal holds until the user turns notifications on
for JustGO in iOS Settings. Sign-out, an account switch, Delete account, a
converted or cancelled trial and a plan change cancel or move the reminder.

JustGO's own subscription records are in
[What the API stores](../operations/APPLE_SETUP.md#what-the-api-stores-about-purchases).
They outlive Delete all and Delete account, so a deleted account's purchase
never passes to another owner, and they hold no receipt, payload or journal
content.

**Analytics rule.** The
[analytics rule](../../AGENTS.md#rules-and-what-enforces-them) bans product
analytics and tracking SDKs until Phase 17. Superwall is a billing SDK whose
events go only to Superwall, at `superwallOnly`, so the rule records it as the
one exception, and `scripts/quality/analytics-packages.mjs` does not list it.
Changing the tracking level, or sending app data to Superwall through user
attributes or placement parameters, needs a new privacy review.

## Sentry diagnostic boundary

The October 27 dashboard verification confirmed that the US mobile and API
projects have default server scrubbing and **Prevent Storing of IP Addresses**
enabled. Minidump attachments inherit the organization's Disabled setting.
Aggregated identifying-data sharing is off. Earlier stored synthetic mobile event
JSON had IP null. Sentry still receives a connecting network address for
delivery. Event redaction does not establish that the address is absent from all
infrastructure and security processing.

Anthony signed Sentry DPA 5.1.0 on October 27, verified in the dashboard. The same
audit showed a Business trial with five days remaining, no payment card and no
invoice. No paid upgrade was purchased. Actual event retention was not verified
in the account UI. Distinguish the published Free retention of 30 days from paid
Team and Business retention of 90 days, without promising the trial's effective
period. The DPA prohibits sensitive submissions, so the app and server allowlists
must keep journal and feeling content out of Sentry.

The API project is `4512328864169984`. Its additional sensitive-field list covers
`authorization`, `cookie`, `password`, `token`, `secret`, `body`, `headers`,
`reflection`, `connectionString`, `user.email`, `user.id` and `user.username`.
The local API integration builds allowlisted envelopes directly, without automatic
SDK instrumentation. Ordinary collection is not enabled or deployed. The uptime
monitor checks only public readiness. API and mobile email alert rules were
verified, and Anthony confirmed receipt of the test email.

| Item                        | Implemented boundary / remaining review                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Purpose and basis           | Owner-approved essential error reporting, first published in policy `2026-10-27-essential-errors` and kept in the current `2026-11-13-supabase-edge`. Build 5 enables the optional diagnostics profile, and the matching API reporter is deployed. Build 4, ordinary beta and Dev defaults remain off. The deliberate native crash test is owner-skipped and unverified. Do not treat it as passed or reschedule it without Anthony. Internal upload and general owner UI smoke do not close native cache and payload acceptance or live server-fault delivery acceptance. Ordinary Continue does not authorize analytics expansion.                                                                                                                                                                                                                                |
| Allowed JS fields           | Random event ID and time, error or fatal level, fixed generic error type and reason, handled state, canonical bundle name and numeric source locations, source-map debug UUIDs, app version and build, OS name and version, and environment. Arbitrary error messages, function names and source paths are dropped.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Allowed native fields       | The same operational metadata, allowlisted system exception types with fixed reasons, thread flags and IDs, numeric stack and image addresses, and binary debug UUIDs and sizes. No registers, memory, arbitrary symbols or paths, or raw exception reason is exported. After the event callback, native envelope headers add a random trace ID, the public ingestion key, the configured release and environment, and SDK metadata. Inspect both headers and event bodies on the signed build.                                                                                                                                                                                                                                                                                                                                                                     |
| Allowed server fields       | Generated event and request IDs, error level, fixed message and classification, HTTP 5xx status and optional validated SQLSTATE, plus the configured environment and release and a zeroed event IP. Fixed grouping and tags carry only these classifications. No raw exception, account identity, request, body, header, URL, database query or journal data enters this path.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Exclusions                  | Journal and reflection text, feelings, length analytics, recovery and auth secrets, account, device and install IDs, emails, request headers, bodies and URLs, arbitrary extras, tags and context, breadcrumbs, attachments, screenshots, hierarchy, replay, sessions, profiling, logs and tracing. Provider-derived error tags and trace identifiers are separate from enabled app tracing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Linkage and account changes | The implemented allowlist removes application account, device and install identifiers. Final native-envelope confirmation remains pending. Event IDs identify reports, not accounts. No account-owned diagnostic queue exists to drain or reset on recovery, account switch or deletion. This design does not make all technical metadata legally anonymous.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Local retention             | JS uses at most two in-memory requests with no persisted queue. Cocoa crash files can contain original crash details locally before outbound scrubbing on restart. Inspect the native cache and offline behavior on the signed build.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Provider retention and plan | October 27 subscription readback: Business trial with five days left, DPA 5.1.0 signed and no paid upgrade. Published errors retain 30 days on Developer and 90 on paid plans. Provider event backups expire 30 or 90 days from creation by data type. No per-project retention control was exposed. The trial and downgrade transition remains unexercised. Preserve plan-dependent public wording. [Event retention](https://www.sentry.help/en/articles/13964940-how-long-are-my-organization-s-audit-logs-stored), [backups](https://www.sentry.help/en/articles/13965019-how-frequently-is-data-backed-up).                                                                                                                                                                                                                                                    |
| Deletion and requests       | The filter design omits application account identifiers, so automatic account-deletion lookup is unavailable. Final native identity and context inspection remains pending. Review a requester-supplied event ID and time to identify a report without collecting recovery secrets. Sentry's documented error deletion removes the whole issue, not one event. The operator handles end-user requests. Owner-authorized operator access and whole-issue deletion were verified on October 27 with synthetic JUSTGO-API-2. Reopening its URL showed issue not found. This check does not verify an earlier purge from provider backups. Their documented expiry is recorded above. Do not promise immediate backup erasure. [Provider erasure guidance](https://www.sentry.help/en/articles/16187006-how-do-i-complete-a-gdpr-erasure-request-for-a-user-in-sentry). |
| Build credentials           | Optional `beta-diagnostics` keeps the original app and staging identity. Ordinary beta and Dev defaults remain off. The protected private `org:ci` upload token never enters app or public config. Actual build 5 passed exact-artifact inspection and a separate upload: the source-map debug ID and main arm64 UUID match the Sentry-stored artifacts. Native crash processing, cache and privacy acceptance remains separate. See the [beta guide](../operations/TESTFLIGHT_BETA.md).                                                                                                                                                                                                                                                                                                                                                                            |

The [beta guide](../operations/TESTFLIGHT_BETA.md#optional-crash-reporting-profile) owns the optional build and upload path. October 27 notice approval and DPA acceptance do not close the App Privacy categories and linkage or the signed-native gates. Phase 14 keeps crash, cache, envelope, symbolication and outage acceptance before external testing. Analytics remains separately deferred until after paid launch.

## Retention decisions for review

| Record                                | Starting position                                                                                                    | Decision and evidence needed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local and chosen cloud collections    | Guest-local, optional account sync and private CloudKit                                                              | Verify Delete all versus Delete account across the live service, managed Auth, CloudKit and disconnected devices. Provider-copy expiry and native cleanup remain Phase 14 work. User files remain separate.                                                                                                                                                                                                                                                                                                                     |
| Analytics events                      | Architecture proposes 90 days                                                                                        | Post-launch Phase 17 review and approval, and a matching PostHog configuration. No launch collection or existing retention guarantee.                                                                                                                                                                                                                                                                                                                                                                                           |
| Security records                      | Permanent minimal deletion and revocation records. Bounded abuse-record cleanup eligibility.                         | Owner-approved permanent identifiers and digests prevent resurrection and contain no journal content. Migration 0015's abuse and expired-transfer cleanup still needs its Phase 14 schedule and first-run evidence.                                                                                                                                                                                                                                                                                                             |
| Database backups and operator exports | Owner selected seven-day Pro defaults. The actual organization is Free.                                              | Confirm the launch plan and dashboard value before promising seven days. No upgrade has been authorized. A restore checklist exists. A hosted rehearsal remains a Phase 14 paid-launch gate. Do not retain ad hoc operator exports beyond their reviewed purpose.                                                                                                                                                                                                                                                               |
| Support and suggestions               | Delete after twelve months unless the conversation remains open                                                      | The owner decision includes voluntarily supplied attachments. Run the [support procedure](../operations/SUPPORT.md) once before launch ([#96](https://github.com/anthonyyoo24/justgo/issues/96)).                                                                                                                                                                                                                                                                                                                               |
| Application and vendor logs           | Supabase function logs for the API, at the Free plan's setting. The legal-page Worker keeps its invocation logs off. | P15-2 lane 5 and P15-9 lane 9 found only method, path, status and timing lines, with no token, body or writing. The notice says a limited period set by the service plan, with no number. Safe application serializers are implemented. Published runtime-log retention is one hour for Vercel on Hobby and one day on Pro. Supabase retains API and database logs for one day on Free and seven days on Pro. Verify final launch settings and separate edge, firewall and provider retention before a broader numeric promise. |
| Billing and legally required records  | Keep subscription records with their owner after the subscription ends and after deletion. Superwall until deleted.  | The candidate states both. JustGO's rows have no expiry yet, and `billing_events` is never purged, so set an expiry once tax and refund duties are confirmed. Superwall deletion on Delete account waits on P16-11. App account deletion does not cancel an Apple subscription. [Billing and Superwall](#billing-and-superwall).                                                                                                                                                                                                |

Anthony originally selected seven-day backups on Supabase Pro. On October 28 he
replaced that with encrypted nightly backups in Cloudflare R2 on the Free plan.
Phase 15 sets their retention period, and the notices must state it. Supabase
documents seven accessible daily backups on Pro and recommends self-managed
exports for Free projects. Do not turn the approved target into a current
guarantee. See [Supabase backup documentation](https://supabase.com/docs/guides/platform/backups).

**Provider recovery copies.** Supabase Free has no daily-backup entitlement but
can still hold background provider backups, and a paused Free project can be
recovered for up to a year. Supabase DPA §11.2's 30-day export window applies at
agreement termination, and whole-project deletion within 30 days is not
per-account erasure. Neither is a deadline for deleted journal rows. Keep
operator exports access-restricted, with a purpose and an expiry, and reconcile
deletions and revocations before a restored database reopens. For
Washington-covered health data, backups must drop deleted data within six months
after the request is authenticated
([RCW 19.373.040](https://app.leg.wa.gov/RCW/default.aspx?cite=19.373.040)).
Obtain documented expiry evidence before affected use
([#96](https://github.com/anthonyyoo24/justgo/issues/96)). A visible backup list
or a plan name is not that evidence.

**Security records.** Anthony approved keeping the minimal deletion and
revocation records with no expiry: account and credential identifiers,
timestamps, digests, canonical provider mappings and session revocation markers.
They stop old identity material from reactivating a deleted owner, and they let a
lost-response deletion retry return the same result. They hold no journal
content, and the runtime cannot delete them. Removing a marker could let a
revoked proof create a new empty account, though it would not restore the
deleted journal. Do not remove a marker only because its former screen is gone.
Reassess each marker and managed mapping against its function when those
functions or the credential protocol change. Keeping them serves an engineering
purpose. It is not a finding that permanent retention is proportionate in every
jurisdiction.

## Detail the public notices leave out

Phase 13A PR 5 rewrote the public Privacy Policy and Terms in plain language at Anthony's request (November 15, 2026). The behavior is unchanged. The earlier, longer public text is in Git history (`2026-11-14-us-east`). These facts left the public text and stay true:

- **Provider names and region.** At Anthony's request (November 15, 2026) the public Privacy Policy names only Apple and Google, for sign-in, iCloud Sync and on-device sign-in storage, and describes the rest by role. On November 16, 2026, Anthony chose to keep the host by role too ([Host described by role](SUPABASE_NOTICE_REVIEW.md#host-described-by-role-p15-10)). The providers are Supabase (Auth, PostgreSQL and the `api` Edge Function, in us-east-1, Virginia), Cloudflare R2 (encrypted backups), Sentry (app and server error reports, processed in the United States), a Cloudflare Worker (the legal pages, with the old Vercel copy only for builds that embed its links) and Gmail (the support inbox). [Services and planned additions](#services-and-planned-additions) owns their details, and the [Supabase notice review](SUPABASE_NOTICE_REVIEW.md#us-region-candidate) the region.
- **Sentry reports.** A report can hold a random event identifier, a generic error classification, stack locations, app version and build, OS version and the environment. It excludes request URLs and bodies, screenshots, attachments and interaction history, and session replay, product activity tracking and profiling stay off. Sentry receives the connecting address on delivery, and the report settings keep it out of the stored event. Server reports carry a request identifier, HTTP status, a safe classification and a validated database error code, and exclude raw messages, queries and headers. The [Sentry diagnostic boundary](#sentry-diagnostic-boundary) owns this.
- **Abuse controls** keep protected address hashes, not raw IP addresses ([data handling](#candidate-data-handling)).
- **Backups.** R2 backup objects are scheduled to expire seven days after creation, and deletion normally completes within the next day without a guaranteed deadline. A restore reconciles deletions and revocations before it reopens, stays closed if that cannot be confirmed, may miss changes after the last copy, and signs account users out. [Cloudflare backups](../operations/CLOUDFLARE_BACKUPS.md) owns this.
- **Security records** hold account and credential identifiers, dates and digests, as [Retention decisions](#retention-decisions-for-review) explains. Delete all my data and Delete account keep cleanup pending and retryable when the Apple account or iCloud is unavailable, and both reach app-managed iCloud copies even when iCloud Sync is off.
- **Accounts.** Settings → Account lists verified Apple and Google login methods, and one can be connected or disconnected while one stays. An older installation links its existing protected access to the verified sign-in with no recovery key or transfer code. Changing Apple accounts does not combine unrelated iCloud copies. Reinstalling or restoring a purchase does not sign anyone in. An email supplied by someone else grants no account access.
- **Files.** A signed-in download first syncs and needs a connection, and a signed-out account download may omit newer cloud changes. Older journal-only files restore writing, not a complete history, and cannot recreate a deleted account. Unsaved editor text and unfinished challenges are not in downloads or recovery.
- **Legal reader.** Opening Terms & Privacy or continuing past it records no agreement, legal version or analytics permission.
- **Paid access.** Account and data controls stay reachable when paid challenge access ends.
- **Billing.** The candidate names Superwall but leaves out the device field list, the dashboard features that must stay off, the unidentified-alias gap, the guest account's tables and routes and the API table names. [Billing and Superwall](#billing-and-superwall) owns them.

## App Store disclosure preparation

Optional managed accounts and renewed private cloud journal processing require a fresh label and provider review. Earlier completion-only exclusions do not apply to signed-in feelings and text or to enabled CloudKit copies. Supabase Auth adds provider identifiers, possible email and profile data, and session processing. The actually enabled SDKs and signed behavior determine the final answers. The [release worksheet](RELEASE_DISCLOSURES.md) records the unpublished Apple draft: 13 categories selected, 11 configured and two diagnostic entries unfinished. Approved public notices and Sentry DPA acceptance are separately verified. The billing answers (Purchases and Product Interaction, for App Functionality and Analytics, linked, not tracking) are in [App Privacy answers for billing](../operations/APPLE_SETUP.md#app-privacy-answers-for-billing) and are not entered yet. This inventory does not establish journal-provider clearance, fixed backup expiry, final native privacy acceptance or a paid-production setting.

## Phase 15 provider change candidate

The API runs on the Supabase Edge Function `api`, and TestFlight build 7 pointed
at it until it expired on November 16, 2026. Build 8 and later builds use the
us-east-1 project. Supabase now processes API connection metadata and signed-in journal
requests as well as the database and Auth. R2 stores encrypted app and Auth
snapshots and encrypted deletion and revocation records. Encryption does not
remove those copies from the inventory or prove Not Linked. Vercel holds only
the old legal-page links, and a Cloudflare Worker hosts the legal pages. No new product analytics or mobile data collection is added.

The [Supabase notice](SUPABASE_NOTICE_REVIEW.md) was published on November 13,
2026, as Privacy `2026-11-13-supabase-edge`, and replaced the October 27 policy
that named Vercel as the API host. The plain-language text of November 15
describes Supabase by role, and Anthony kept it that way on November 16
([Host described by role](SUPABASE_NOTICE_REVIEW.md#host-described-by-role-p15-10)). Supabase consent and copy retention, Sentry
diagnostic disclosure and device acceptance remain open Phase 14
responsibilities. No Apple answers were changed.
