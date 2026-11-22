# Optional accounts and cloud synchronization setup

This document records the outside-service settings for Apple, Google, Supabase
Auth and CloudKit, the private Auth-session helper, and the Auth erasure runbook.
The [AGENTS.md rules list](../../AGENTS.md#rules-and-what-enforces-them) owns the
account safety invariants and what enforces them.
[`gate` issues](https://github.com/anthonyyoo24/justgo/issues?q=label%3Agate) own
acceptance status.

The [JustGO Dev app](DEVELOPMENT_BUILDS.md) has its own native app, Google iOS
client and CloudKit container, and uses the same staging API and Auth. Supabase
accepts both native app audiences. The EAS `development` environment belongs to
the Dev app. The `preview` environment holds the TestFlight inputs.

## Provider settings

| Area                     | Setting                                                                                                                                                                                                                                                                                   |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apple identity           | Team `NPDYTJS425`, bundle `com.anthonyyoo.justgo`, the existing signing credentials and the Sign in with Apple capability.                                                                                                                                                                |
| Supabase Auth            | Project `gcjmvtsisivxxorstvkb` ("JustGo US", us-east-1) from build 8. Apple and Google providers are on. Manual identity linking is on. US-10 of the [us-east-1 move](../implementation-plan/supabase-us-move.md) deleted the Canada project `kmcpcauaxlgpevkkenwd` on November 16, 2026. |
| Supabase Apple provider  | The bundle ID is an accepted Client ID and token audience. Users without email are allowed. Nonce validation is on.                                                                                                                                                                       |
| Google clients           | Project `justgo-512319` in the existing organization, with a JustGO Supabase web client and a JustGO iPhone client. The consent screen is External and Testing, with the owner email allowlisted.                                                                                         |
| Google scopes            | `openid`, `profile` and `email` only.                                                                                                                                                                                                                                                     |
| Supabase Google provider | Skip nonce checks is on. See [Accepted security exceptions](#accepted-security-exceptions).                                                                                                                                                                                               |
| CloudKit                 | Container `iCloud.com.anthonyyoo.justgo`, assigned only to `com.anthonyyoo.justgo` under team `NPDYTJS425`. The encrypted private record schema is deployed in Development and Production.                                                                                                |
| Public app inputs        | The Auth, Google and API inputs in `apps/mobile/.env.example`, plus `IOS_BUNDLE_IDENTIFIER`, are set in local development and in the EAS `development` and `preview` environments.                                                                                                        |
| Server-only Auth inputs  | `SUPABASE_AUTH_SECRET_KEY` and the matching Supabase URL and publishable key live in the API host's secret store.                                                                                                                                                                         |

## Accepted security exceptions

The owner approved **Skip nonce checks** for the Supabase Google provider only.
The app uses the free, original native Google Sign-In integration. Its pinned iOS
wrapper does not expose the nonce that Google's SDK generates, so Supabase cannot
compare one. Supabase's iOS guide uses this setting for that case.
Supabase still verifies the token signature and the allowed audiences.

Never turn on Skip nonce checks for Apple. Apple nonce validation stays on. The
app sends Apple the SHA-256 of a fresh random nonce and sends Auth the original
(`provider-token.test.ts`). Never invent a nonce for Google.

The owner approved migration 0020 as a narrow reset. It clears only old server
inline reflection fields and patch receipts. It keeps accounts, completed reps,
frozen context and all writing on the phone. No reset of users, challenge history,
entitlements or phone databases is approved.

Keep legacy-proof compatibility until every supported old installation has
linked its owner or finished its pending deletion, or until the owner approves
ending that support. The legacy-mode row in the
[AGENTS.md rules list](../../AGENTS.md#rules-and-what-enforces-them) lists what
it covers.

## Configure Apple sign-in

Native Apple sign-in exchanges an ID token. It needs no browser Services ID and no
`.p8`-generated OAuth client secret. Native Apple requests no email or name scope,
which is why the provider allows users without email.

Browser Apple OAuth is not set up. To add it:

1. Create an Apple Services ID and its approved website and callback settings.
2. Generate the server-side client secret with the Apple signing key.
3. Put the Services ID first in Supabase's Client IDs list, and keep the native
   bundle ID as an accepted audience.
4. Record the six-month rotation of the browser secret in the operator's secure
   process. Native-only sign-in has no such rotation.

See [Supabase Apple sign-in](https://supabase.com/docs/guides/auth/social-login/auth-apple).

## Configure Google sign-in

Configure the web client and the iOS client for the same permanent bundle. Add the
iOS reversed-client URL scheme. The web client callback is the project's
`/auth/v1/callback`. The web client lists only the `gcjmvtsisivxxorstvkb`
callback. US-10 of the us-east-1 move removed the Canada
`kmcpcauaxlgpevkkenwd` one on November 16, 2026. The native ID-token exchange puts no client secret on the
phone. Browser Google OAuth is a separate setup and acceptance task. See
[Supabase Google sign-in](https://supabase.com/docs/guides/auth/social-login/auth-google)
and the [original Google Sign-In Expo setup](https://react-native-google-signin.github.io/docs/setting-up/expo).

Keep provider secrets in provider and server configuration, never in an
`EXPO_PUBLIC_` variable.

## Link identities and allow browser origins

Manual identity linking serves the explicit link action of a signed-in user. Do not
add custom linking by email. Only a verified Apple or Google Auth subject, mapped
through `managed_auth_accounts`, establishes ownership. A purchase receipt,
public user ID, email address, decoded JWT claim, editable metadata, downloaded
file or request field never does. Never merge accounts by email, including a
hidden Apple email or a different Google email. An identity that already belongs
to another Auth user must fail. See [Supabase identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking).

On November 15, 2026, Anthony replaced the November 2 decision that the switches
never link. Apple and Google are one account with two ways in. Account's switches
still show only the provider of the current sign-in, but turning on the other one
links it to the signed-in Auth user if it is not linked yet, then signs in with
it. The app never unlinks, and turning off the on switch logs out
([Phase 13A plan](../implementation-plan/one-person-phone.md#linking-apple-and-google),
`ManagedAccountScreen.test.tsx` and `managed-controller.test.ts`). An identity
that already has its own Auth user is refused with `identity_already_exists`,
and the app keeps the current sign-in.

Add no Auth hook or database trigger on the Auth schema that raises Postgres
error `PT403`. Supabase Auth sends it to the callback as `access_denied` with no
`error_code`, which the web callback in `managed-auth.ts` reads as the user
cancelling the provider sheet, so a refusal there would look like a quiet cancel.

This needs **Allow manual linking** (`GOTRUE_SECURITY_MANUAL_LINKING_ENABLED`) on
under Authentication, Sign In / Providers, in the hosted project
`gcjmvtsisivxxorstvkb`. The code changes no provider setting. Check the setting
before the iPhone acceptance gate, and change it only with Anthony's go.

Real web Auth uses PKCE and `/auth/callback`. In Supabase, allowlist only approved
browser origins and callback URLs, and set the API's `CORS_ORIGINS` to match.

## Anonymous sign-ins for guests

With `BILLING_ENABLED` on, a guest gets a Supabase anonymous user and a JustGO
guest account, so its purchase, access check and catalog download have an
owner (P16-13 in the [Phase 16 plan](../implementation-plan/phase-16-billing.md)).
The account holds no name, no email and no private history.

- The API accepts an anonymous user only while `BILLING_ENABLED` is on, and
  only when no identity has joined it. With the flag off it refuses anonymous
  users with 401, as before. An anonymous user with an identity, and any other
  user without an Apple or Google identity, stays refused.
- `managed_auth_accounts.guest` marks the account. `POST /v1/auth/session`
  and `GET /v1/auth/session` answer `guest: true` for it and leave the field
  out for every other account, because TestFlight builds 8 to 10 parse the
  session with a strict schema that has no `guest`. Linking Apple or Google to
  the same Auth user keeps the account and clears `guest` on the next exchange
  or request, and a database trigger refuses any change back to `true`.
- A guest bearer reaches `GET /v1/access`, `GET /v1/challenges`,
  `POST /v1/billing/verifications`, the `/v1/auth/session` and
  `/v1/auth/logout` routes and `DELETE /v1/account`. Every other bearer route
  answers 403 `SIGN_IN_REQUIRED` and writes nothing.

On the phone (P16-14), with `EXPO_PUBLIC_BILLING_ENABLED` on:

- Continue enters guest mode at once. The controller in
  `apps/mobile/src/app-support/identity/auth/managed-controller.ts` makes the
  anonymous user and the guest account in the background, and retries on open,
  foreground and reconnect. Offline, the guest stays in the app, and a guest
  saved by an older build gets its account at the next launch.
- The guest bearer goes only to `/v1/access`, `/v1/challenges` and
  `/v1/billing/verifications`, through the `GuestAccountClient` that
  `AppProvider` builds. The guest's journal, history and completions stay on the
  phone. The identity snapshot keeps `account` null for a guest and names the
  guest account in `guestAccountId`, which owns paid access and Superwall's
  `identify`.
- Sign-in from a guest links the provider to the anonymous user, so the account
  ID stays the same and the guest collection is adopted (#492). When Auth
  answers `identity_already_exists`, the phone signs in to the existing account,
  adopts the guest collection, re-verifies the purchase and revokes the guest
  session. P16-15 cleans up the guest account left behind.
- A guest bearer that the API refuses and renewal cannot fix, such as one whose
  account P16-15 cleaned up, is never reused or refreshed. The phone signs out
  of Supabase locally and makes a new anonymous user and guest account. It never
  sends a guest to sign-in.
- A guest's Delete all data clears the phone, deletes the guest account with
  `DELETE /v1/account` under the guest bearer and then makes a new one.
- With the flag off, a guest gets no anonymous user or guest account, as before.

Whether Supabase keeps the user ID through a native ID-token link, and whether
the same provider token can sign in after `identity_already_exists`, is not yet
proven on a hosted project (Appendix A items 8 to 10 in the
[Phase 16 plan](../implementation-plan/phase-16-billing.md)).

This needs **Allow anonymous sign-ins** on under Authentication, Sign In /
Providers. It stays off in every hosted project until Anthony says yes, and the
code changes no provider setting. Supabase limits anonymous sign-ins per IP
address, 30 an hour by default, under Authentication, Rate Limits. Keep that
default. The API's `managed-auth` limit and the guest account cleanup in P16-15
also bound how many accounts a script can make.

## Keep private tables off the Data API

Private application tables stay in the `justgo` schema with forced RLS and narrow
`justgo_runtime` privileges. Do not add `justgo` or `justgo_auth_private` to the
Data API's exposed schemas. Grant no application data to `anon`, `authenticated`
or `PUBLIC`.

## Live Auth session privileges

The API verifies the bearer with Auth, then checks the JWT's `session_id` against
the live `auth.sessions` row. A valid signature and expiry do not show that the
user has not signed out. See
[User sessions](https://supabase.com/docs/guides/auth/sessions).

Hosted Supabase does not allow `postgres` to grant custom roles access to its
managed `auth` schema. The API therefore uses
[Supabase's private-helper pattern](https://supabase.com/kb/troubleshooting/permission-errors-when-granting-custom-roles-access-to-the-auth-schema).
The ordinary migrator cannot grant itself Auth access.

After the registered application migrations, the project's `postgres` operator
runs the versioned
[session-check-v1.sql](../../apps/api/scripts/managed-auth/session-check-v1.sql).
Its one helper returns a boolean for the exact session and subject, plus
`not_after`. The arguments come from the API's verified JWT, never from
client-selected owner fields. A direct backend SQL connection has no PostgREST
`auth.uid()` context, so the verified server arguments are the ownership boundary.

The helper's privileges:

- It is a SQL function, `STRICT` and `STABLE`, with `search_path=''`, fully
  qualified Auth objects and `postgres` ownership.
- `PUBLIC` and the Data API roles have no access to its schema or function.
  `justgo_runtime` has only `USAGE` and `EXECUTE`.
- The obsolete direct Auth-column grants are removed.
- The runtime gets no Auth records, no writes, no administrator role and no
  ability to replace the function. Application RLS stays forced and unchanged.

`/ready` checks the helper's body, types, owner, security settings and privileges,
and fails closed when any of them is wrong. After setup on a hosted database,
verify with the real runtime role:

1. Call the helper with fresh random UUIDs. It returns false.
2. Read and write Auth directly. Both fail.
3. Read another owner's application rows. The read fails.

## API secrets

`apps/api/.env.example` lists the variables, and `apps/api/src/config.ts`
validates them. Store values in the deployment's secret manager. Do not commit
them or print them in build logs. Keep the runtime and migration database
credentials separate, and never deploy `MIGRATION_DATABASE_URL` as the runtime
connection.

`SUPABASE_AUTH_SECRET_KEY` must have permission for hard Auth user deletion
through `auth.admin.deleteUser(id, false)`. See the
[deleteUser reference](https://supabase.com/docs/reference/javascript/auth-admin-deleteuser).
A configured string does not prove the key works. Validate erasure on a disposable
staged account.

## Mobile and CloudKit configuration

`apps/mobile/.env.example` lists the public mobile inputs.

iCloud Sync is opt-in, off by default and independent of provider login. The
internal ad hoc build pairs `EXPO_PUBLIC_ICLOUD_CONTAINER_IDENTIFIER` with
`ICLOUD_CONTAINER_ENVIRONMENT=Production`. Both values are public build metadata.
Set the pair explicitly in preview and production before their builds. Follow
[APPLE_SETUP.md](APPLE_SETUP.md) for the Apple side.

The deployed CloudKit schema:

| Record type        | Field                    | CloudKit type    |
| ------------------ | ------------------------ | ---------------- |
| `JustGoCollection` | `generation`, `revision` | String           |
| `JustGoCollection` | `wasReset`, `closed`     | Int(64)          |
| `JustGoValue`      | `generation`, `itemId`   | String           |
| `JustGoValue`      | `value`                  | Encrypted String |

The schema has no custom query indexes and no public `_world` or `_icloud` grants.
The bridge uses private custom zones. Deploying the schema copies no user records.
Create `value` as Encrypted String from the start. Keep the signed build's
environment consistent with the deployed schema, and inspect the final IPA.

To run CI's `native-icloud` `swift test` command locally, prefix it with
`DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer`.

## Pending Auth erasure operations

Account deletion fences the account, removes application data and records a
receipt plus private `managed_auth_deletions` work. Auth hard deletion runs
outside that transaction. A known `user_not_found` after hard deletion counts as
success. Other failures stay pending, and the original deletion proof can replay
the same receipt.

When the original phone never returns, run the operator command. It retries up
to 50 pending deletions:

```sh
pnpm --filter @justgo/api run auth:cleanup
```

Run it only in an authorized operator environment with:

- `MIGRATION_DATABASE_URL` resolving to `justgo_migrator`. The command refuses the
  runtime connection and role.
- The matching Supabase configuration and the server-only deletion secret.

The command checks the canonical mapping and deleted-owner state, prints counts
only, and exits nonzero if any attempt fails. A provider deletion followed by a
database-marker failure is safe to retry. The command does not purge tombstones.

To count the backlog without exporting account identifiers or private content:

```sql
SELECT count(*) AS pending_auth_deletions
FROM justgo.managed_auth_deletions
WHERE completed_at IS NULL;
```

No hosted worker, cron job or workflow runs this command. Before production
activation, assign an operator and an approved retry and alert cadence, so that
erasure does not depend on the phone reconnecting.

## Abandoned guest accounts

A guest account (P16-13) that nobody uses still holds a `users` row, a mapping
and a Supabase anonymous user. The operator command deletes guest accounts made
more than 30 days ago that hold no subscription whose expiry falls within the
last 30 days or later. It never touches an account that Apple or Google has
linked. Each one goes through the account deletion path, so it gets a
`managed_auth_deletions` row, and `auth:cleanup` then hard-deletes its Auth user.

```sh
pnpm --filter @justgo/api run guest:cleanup --dry-run
pnpm --filter @justgo/api run guest:cleanup
pnpm --filter @justgo/api run auth:cleanup
```

- It needs `MIGRATION_DATABASE_URL` resolving to `justgo_migrator`, separate
  from `DATABASE_URL`, and refuses any other connection or role. It sends no
  provider request, so it needs no Supabase secret.
- `--dry-run` lists the accounts and writes nothing. A run takes at most 100
  accounts, so rerun it until it reports `count` 0. It prints only counts and
  user IDs, and exits nonzero on any failure.
- Each account is deleted in one transaction under its owner lock, after the
  command checks it again. A guest that links or subscribes during the run is
  kept, a failure leaves no half-deleted account, and a rerun is safe.
- A cleaned guest keeps no deletion receipt. Its bearer answers 401, and the
  phone makes a new guest account (P16-14). A subscription the old guest held
  moves to the next account that verifies it.

Running it against staging or production is a deploy step and needs Anthony's
go. No hosted job runs it yet. Scheduling it is gate
[#581](https://github.com/anthonyyoo24/justgo/issues/581).

### Anonymous Auth users with no account

An anonymous Auth user that never reached `POST /v1/auth/session` exists only
in Supabase, so the command cannot see it. Delete those in the Supabase SQL
editor, only with Anthony's go. Count them first:

```sql
SELECT count(*) FROM auth.users u
WHERE u.is_anonymous IS TRUE
  AND u.created_at < now() - interval '30 days'
  AND NOT EXISTS (
    SELECT 1 FROM justgo.managed_auth_accounts m WHERE m.auth_user_id = u.id
  );
```

Then delete them in one transaction. The guard stops it when the editor's role
cannot read the mappings, because forced RLS would otherwise hide every mapping
and the delete would reach anonymous users that hold an account:

```sql
BEGIN;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM justgo.managed_auth_accounts) THEN
    RAISE EXCEPTION 'justgo.managed_auth_accounts is not readable here';
  END IF;
END $$;
DELETE FROM auth.users u
WHERE u.is_anonymous IS TRUE
  AND u.created_at < now() - interval '30 days'
  AND NOT EXISTS (
    SELECT 1 FROM justgo.managed_auth_accounts m WHERE m.auth_user_id = u.id
  );
COMMIT;
```

## Gate cases not yet in an issue

Each gate below has an open issue, but the issue does not name these cases.

- [#117](https://github.com/anthonyyoo24/justgo/issues/117), existing-phone
  migration: lost exchange responses, revoked proofs, returning provider sign-in
  and old pending deletion receipts, with no replacement owners.
- [#81](https://github.com/anthonyyoo24/justgo/issues/81), sign-in matrix: hard
  Auth deletion with the real administrative key, interrupted provider or marker
  cleanup, original-proof replay after provider removal, and the operator retry.
  Also hidden or different provider email; guest adoption after the sign-in
  disclosure; the same journal after logout, offline edits and sign-in again to
  the same owner; and conflicts from a second signed-in device.
