# Staging API and database releases

The staging API is one Supabase Edge Function, `api`, in the Supabase project
**JustGo US**. The manual
[Staging API release workflow](../../.github/workflows/staging-api.yml) builds
the reviewed tag, deploys it as `api-candidate`, probes it, and only then deploys
the same bundle as `api`. `pnpm run release:staging:local` only dispatches that
workflow and prints its receipt, so the Mac deploys nothing. Every deploy,
migration and secret change needs Anthony's go.

The Cloudflare Worker that served staging before the function is retired, and
P15-5 of the [Phase 15 plan](../implementation-plan/phase-15-supabase-api.md)
removed its code and release lane. Git history keeps them and the earlier Worker
evidence.

Release probes do not establish real managed-account, performance,
alert-delivery or native acceptance.

## Fixed target

`stagingProjectRef` in
[`scripts/release/staging-supabase.mjs`](../../scripts/release/staging-supabase.mjs)
pins the project ref `gcjmvtsisivxxorstvkb`, and `stagingFunctions` pins the
function names `api` and `api-candidate`. `stagingProject` and
`hostedMigrationOptions()` in
[`apps/api/scripts/staging-release-guard.ts`](../../apps/api/scripts/staging-release-guard.ts)
pin the same ref and its session pooler host, and a test keeps the two refs
equal. [Staging readiness diagnostic](../../.github/workflows/staging-health.yml)
reads that project's `/ready`. `stagingTarget` in
[`scripts/release/staging-api.mjs`](../../scripts/release/staging-api.mjs) pins the
repository, the protected environment and its sole reviewer. The lane refuses a
`SUPABASE_PROJECT_REF` that differs from the pinned ref, so it cannot select
production. A future production project needs separate credentials and its own
approved procedure.

[`supabase/config.toml`](../../supabase/config.toml) gives both functions the
same entrypoint and `verify_jwt = false`, because the API checks its own bearer.
The lane reads each function back and refuses one that is not `ACTIVE` or that
verifies JWTs. The function URL is
`https://<ref>.supabase.co/functions/v1/<name>`, and
`stripFunctionPrefix` in `apps/api/src/edge.ts` removes the `/<name>` prefix the
function receives.

<a id="local-branch-staging-tests"></a>

## Run a release

1. Merge the reviewed source under the
   [Git and autonomy](../../AGENTS.md#git-and-autonomy) rules. The release needs a
   successful **Foundation checks** run from the push to `main` for that commit.
   CI on the PR does not count. With Anthony's go, create the reviewed tag on the
   merged commit and push it.
2. Check out that tag in a clean checkout and preview the run. The dry run
   refuses a dirty checkout or a HEAD that is not the tag's commit, builds the
   bundle, prints each step and ends with `dry run, no deploy`. It contacts
   neither GitHub nor Supabase.

   ```sh
   pnpm run release:staging:local --tag <tag> --operation deploy --dry-run
   ```

3. Run it again without `--dry-run`. The command dispatches **Staging API
   release** on `main` with `gh workflow run`, prints the run URL, waits for the
   run and prints its `staging_` receipt lines. You can also dispatch the
   workflow from GitHub with the same inputs.
4. Review the source and operation, then approve the protected environment job.
   Provider credentials reach only its release step.
5. Read the receipt. A `staging_supabase_release` receipt names the source SHA,
   the previous SHA and function version, the bundle SHA-256 and size, and the candidate and
   serving function versions. A failed or cancelled run is not a receipt.

`--operation` is `deploy`, `migrate-deploy` with `--plan <sha256>`, or `secrets`.

Inside the job, the lane:

1. Reads the serving `/health` source SHA as `previousApiSha`. When `api` does
   not exist, `previousApiSha` is the fixed marker `none`, which the guard
   accepts only for a project with no applied migrations, as
   [First release](#first-release) describes. A listed `api` that cannot name
   its source still fails the run. When `api` already serves the release SHA,
   it stops with `unchanged`.
2. Holds the database guard in `apps/api/scripts/staging-release-guard.ts`: the
   hosted target, restricted role, trusted TLS and a complete applied Drizzle
   history. One PostgreSQL session advisory lock stays held through the serving
   deploy. GitHub also serializes these jobs without cancelling an active one.
3. Builds `supabase/functions/api/dist/edge.mjs` from tracked sources with
   `apps/api/scripts/edge-build.mjs`. The bundle stays at or under 5 MB, and a
   generated `release.mjs` names the source SHA, because function secrets are
   project-wide.
4. Deploys the bundle as `api-candidate` and checks `/health`, `/ready` and the
   unauthenticated 401 guards with the release SHA.
5. Rechecks the database lease, deploys the same bundle as `api`, probes it the
   same way, and reads back that `api`'s version changed.

## Roll back

Rollback is the same lane run on the previous tag with `deploy`. Never roll back
across a schema change: when the newer release applied a migration, keep old and
new compatibility and repair forward.

## Function secrets

The `secrets` operation sets the function secrets from the protected
`STAGING_FUNCTION_SECRETS` environment secret, a dotenv file. It deploys nothing.
The lane accepts only the runtime names in `functionSecretNames`, requires the
staging and managed values, a transaction-pooler `DATABASE_URL` on port 6543 as
`justgo_runtime.<ref>`, a PEM `DATABASE_CA_CERT` and long random keys. It refuses
`SUPABASE_*`, `JUSTGO_SOURCE_SHA`, `API_SENTRY_RELEASE` and `PORT`, since the
platform or the bundle sets those. `functionSecretRules` refuses each value the
API's `readConfig()` would refuse at boot, such as `DATABASE_SSL=true` or the
API's local default `IDENTITY_RATE_LIMIT_KEY`, with a
code that names the field and not the value, as in
`STAGING_SUPABASE_SECRET_DATABASE_SSL_INVALID`.
`apps/api/tests/scripts/staging-function-secrets.test.ts` runs the rules
against the real `readConfig()`, so a rule that drifts looser fails it. It writes the file mode 0600 under
`$RUNNER_TEMP`, removes it, confirms the names with `secrets list`, and probes
`api` when it exists. The receipt holds names only. Never put secret values in
process arguments, source, receipts or chat.

### Billing secrets

Billing stays off on staging, so the lane does not accept its names yet. Before
`BILLING_ENABLED` turns on anywhere, the function secrets need the App Store
Server API settings in [Apple setup](APPLE_SETUP.md#verifying-a-purchase),
`SUPERWALL_WEBHOOK_SECRET`, `BILLING_REPAIR_SECRET`, and the
[Superwall erasure](APPLE_SETUP.md#superwall-erasure-on-account-deletion)
settings `SUPERWALL_API_KEY` and `SUPERWALL_APPLICATION_ID`, and
`functionSecretNames` and `functionSecretRules` need those names. Point
Superwall's webhook at `/v1/billing/superwall-events` on the function URL, and
schedule a Supabase Cron job that posts to `/v1/billing/repair` about every 15
minutes with the repair secret from Vault. [Apple setup](APPLE_SETUP.md#superwall-events-and-repair)
describes both routes. Never put any of these values in source, receipts or
chat.

## Credentials and approval protection

The workflow reads these from the protected `justgo-staging` environment. No
secret is copied into source, the bundle or a build child.

| Secret                         | Purpose                                                                                  |
| ------------------------------ | ---------------------------------------------------------------------------------------- |
| `SUPABASE_ACCESS_TOKEN`        | Supabase CLI access for function deploys and secrets. Only the release steps receive it. |
| `MIGRATION_DATABASE_URL`       | Restricted migrator connection. Never the runtime connection or a `postgres` login.      |
| `DATABASE_CA_CERT`             | Trusted PEM CA for that migration connection.                                            |
| `STAGING_RECOVERY_ATTESTATION` | Reviewed current recovery evidence, required only for pending migrations.                |
| `STAGING_FUNCTION_SECRETS`     | The function's runtime secrets, read only by the `secrets` operation.                    |

The one protected variable is `SUPABASE_PROJECT_REF`.

The Supabase CLI comes from the SHA-pinned `supabase/setup-cli` action at CLI
version 3.1.0, not from npm, so nothing new installs on the Mac. Its telemetry is
off, and its child process gets only `PATH`, `HOME`, `DOCKER_HOST` and the
access token.

Naming a token scope or protected setting here does not accept it. Verify each
through separately approved setup.

The workflow checks for sole-owner review and the exact main-only branch policy,
before the protected job and again inside it. Adding another user or team
reviewer fails that guard, because GitHub lets any one configured reviewer
approve. These checks do not replace Anthony's approval of the environment job.

## Local Edge runtime check

`pnpm run test:edge` builds the bundle and runs the managed sign-in, read, write,
idempotent retry, error envelope, account deletion, startup redaction, deferred
error delivery and outbound adapter routes in the pinned Edge runtime against
loopback `justgo_test`. CI runs it in the `database` job. It is local evidence only,
not hosted CPU, latency or account acceptance.

## Load test

`apps/api/scripts/load-test.ts` measures saving, history and purchase checks
against loopback `justgo_test` with synthetic accounts. It refuses any other
database, a non-`justgo_runtime` login, `NODE_ENV=production` and Vercel. The
API runs in the script's process with the configured rate limits
(`IDENTITY_RECOVERY_RATE_LIMIT`, `ACTIVITY_WRITE_RATE_LIMIT`,
`ACCOUNT_EXPORT_RATE_LIMIT` and the fixed per-person and per-address lanes), which match
hosted only when neither the local `.env` nor the hosted secrets change them.
It uses the fixture sign-in provider and the stub Apple store, so nothing
leaves the machine. A forked driver then runs three phases:

1. **Sign-in burst.** Every user (at least `LOAD_BURST`) exchanges a provider
   session through `POST /v1/auth/session` at once.
2. **Setup, untimed by the mixed numbers.** Each user verifies one purchase and
   uploads `LOAD_SEED` completions and journal versions in batches of 50, all
   users at once.
3. **Mixed, `LOAD_SECONDS` long.** Each user loops with no pause: 40% save one
   completion and its journal version, 15% read the whole history at 50 a page,
   25% `GET /v1/access`, 15% `GET /v1/progress/summary` and 5% verify a purchase.

The server samples the pool queue, lock waits, active backends, event-loop p99
and the CPU of the API and of Postgres, and prints them with the driver's
p50, p95 and p99 per operation and status counts. Prepare the database, then run
it from `apps/api`:

```bash
DATABASE_POOL_MAX=1 LOAD_USERS=50 LOAD_SECONDS=30 LOAD_SEED=200 npx tsx --env-file=.env scripts/load-test.ts
```

`LOAD_SHARED_ADDRESS=on` sends every request from one client address, as a
carrier NAT or a shared Wi-Fi would.

### Results, 2026-11-22

On the Mac mini (Apple M4, 10 cores) with Homebrew PostgreSQL 17, 30 seconds a
run. All requests answered 200 unless the row says otherwise, and no run saw a
lock wait.

| Pool | Users                               | Mixed req/s | Mixed p50 / p99 (ms) | Setup upload p50 (ms) | API CPU | Postgres CPU | Errors                                                               |
| ---- | ----------------------------------- | ----------- | -------------------- | --------------------- | ------- | ------------ | -------------------------------------------------------------------- |
| 1    | 50                                  | 266         | 180 / 250            | 1,536                 | 83%     | 15%          | none                                                                 |
| 5    | 50                                  | 331         | 146 / 220            | 754                   | 104%    | 23%          | none                                                                 |
| 1    | 200                                 | 316         | 603 / 745            | 4,989                 | 81%     | 17%          | 235 of 1,495 setup uploads 503 after the 5-second pool wait          |
| 5    | 200                                 | 336         | 568 / 728            | 3,074                 | 104%    | 23%          | none                                                                 |
| 5    | 200, one address                    | 342         | 343 / 462            | 1,820                 | 104%    | 23%          | 80 of 200 sign-ins and every purchase check past the 60th answer 429 |
| 5    | 200, one address, per-person limits | 339         | 555 / 724            | 3,052                 | 104%    | 24%          | none                                                                 |

Purchase checks ran about twice the other operations' latency, because each one
writes the subscription and reads access back. The sign-in burst of 200 finished
in 0.2 to 0.3 seconds on either pool.

What the numbers say:

- **The single API process is the limit.** It stays at about one full core
  while Postgres uses under a quarter of one, and the pool queue holds nearly
  every user. A fifth connection adds only about 25% throughput. Hosted, each
  Edge isolate has its own pool, so isolates, not the pool, add capacity.
- **Pool 1 fails a large upload burst.** 200 accounts uploading 50-row batches
  into one process at once pushed some waits past `connectionTimeoutMillis`
  (5 seconds), and those requests answered 503 `UNAVAILABLE`. Pool 5 served the
  same burst. A first sync after sign-in is that kind of burst.
- **The per-address limits bound first behind a shared address.** One address
  got 120 sign-ins (`managed-auth`) and 60 purchase checks (`billing`) every 10
  minutes. Users past them got 429, and those without a saved purchase then got
  403 `ACCESS_REQUIRED` from the progress summary. Saves, history and access
  were not affected. The per-account limits (600 write batches and 3,000
  history pages every 10 minutes) were never reached.
- **Per-person limits fixed it.** The last row reran the shared-address phase
  after sign-in and purchase checks moved to per-person budgets (below). All 200
  sign-ins and 413 purchase checks answered 200 from one address. Its latencies
  match the 200-user run with separate addresses, because no request is a cheap
  429 any more. A purchase check now takes two owner transactions, so its mixed
  p50 rose to about 1.7 seconds behind a full pool queue.

Applied 2026-11-22 with Anthony's go: the `DATABASE_POOL_MAX` function secret
is 3 on the JustGo US project, so each isolate holds up to 3 database
connections. The code default stays 1. Isolates times pool must stay under the
Supavisor client limit of the compute size, which is 200 on the Free plan's
Nano compute. The function logs for the day before showed at most 2 isolates in
any minute, so the pool uses about 6 of the 200. The secret was set in the
Supabase dashboard, because the `secrets` operation's `functionSecretNames` does
not list it. That operation only sets names, so it leaves this one in place. A
sustained run of 503 `UNAVAILABLE` answers, such as requests that wait past the
five-second pool timeout, emails Anthony through the Sentry alert in
[Beta operating controls](TESTFLIGHT_BETA.md#beta-operating-controls).

### Sign-in and purchase-check limits

Anthony approved per-person limits on 2026-11-22, so people behind one address,
such as office Wi-Fi or carrier NAT, do not block each other. The constants are
in `apps/api/src/identity/service.ts`, and every window is 10 minutes:

| Lane                                               | Keyed by              | Limit | Counted                                                        |
| -------------------------------------------------- | --------------------- | ----- | -------------------------------------------------------------- |
| Sign-in (`/v1/auth/session` and `/v1/auth/logout`) | Client address        | 1,200 | Before Auth verification, so a flood of bad bearers is bounded |
| Sign-in                                            | Verified Auth subject | 120   | After Auth verification, before the owner transaction          |
| Purchase check (`POST /v1/billing/verifications`)  | Client address        | 1,200 | Before Auth verification                                       |
| Purchase check                                     | Verified account      | 30    | After Auth verification, before Apple is asked                 |

Neither per-person key comes from a request field: the Auth subject comes from
Auth's answer, and the account from the owner mapping. Each per-person count
commits in its own transaction before the work, so a request that later fails
still counts, and no provider call runs inside it. A purchase check no longer
reaches Apple without a valid bearer or past its account's limit.

Why these numbers. One phone signs in a few times and checks its session on
launch and foreground, so 120 an Auth subject (one every 5 seconds) is about 10
times what one person needs, and 30 purchase checks an account is far beyond a
purchase and a restore. The address backstops are 10 and 20 times the old
limits. 1,200 every 10 minutes is 2 a second from one address, which serves the
200-user shared-address run (200 sign-ins and 413 purchase checks) with room to
spare, and still bounds the Auth calls a flood of invalid bearers can cause from
one address. Supabase's own per-address limit on anonymous sign-ins stays in
force. The legacy `identity` and `recovery` lanes keep their per-address limits.

This is local evidence only. It leaves out the hosted Auth call each request
makes, network time to the database, isolate scaling, the Superwall webhook and
repair routes, and floods of invalid bearers. Gate
[#101](https://github.com/anthonyyoo24/justgo/issues/101) keeps the hosted run.

## Staging database

The staging database is the Supabase project **JustGo US**, project ref
`gcjmvtsisivxxorstvkb`, in `us-east-1` on the free plan, under the organization
**anthonyyoo corp**. Anthony created it on 2026-11-13. The
[move plan](../implementation-plan/supabase-us-move.md) owns the move from the
Canada project `kmcpcauaxlgpevkkenwd`, which served staging before it. That
plan's US-10 deleted it on November 16, 2026. The lane can no longer release to Canada. Production
is not provisioned.

To provision a database, follow this order:

1. As an administrator, review `apps/api/scripts/provision.sql` and apply it once.
   It creates the `justgo_migrator` and `justgo_runtime` roles, the private
   `justgo` and `drizzle` schemas, and their grants and limits. Give each role an
   independent random password through a secure administrative channel. Never put
   a password in a migration.
2. Connect the migration role directly or through the **session** pooler, which
   listens on port 5432. Staging uses host
   `aws-1-us-east-1.pooler.supabase.com` and username
   `justgo_migrator.<project-ref>`. Supply the project's CA and keep certificate
   and hostname verification on.
3. Apply the application migrations with `pnpm run db:migrate`.
4. Connect the runtime role with its own password through the **transaction**
   pooler, the same host on port 6543, as `justgo_runtime.<project-ref>`. The `api` function and
   the Vercel API that build 5 still uses both connect this way.

Supabase records the administrative provisioning as its own migration,
`foundation_roles`. Drizzle's journal in schema `drizzle` records the application
migrations from `0000_foundation.sql` on. Keep the two runners separate.
Generate a later domain migration with
`pnpm --filter @justgo/api run db:generate --name <feature_name>`, or a custom one
with Drizzle Kit's `--custom` option, and review the generated SQL and journal
together. Managed Auth also needs the operator-installed session-check helper in
[account setup](ACCOUNT_SYNC_SETUP.md#live-auth-session-privileges).

Give each new owner-scoped table `USING` and `WITH CHECK` policies for
`justgo_runtime`, only the grants its operations need, and an index on `user_id`.
PostgreSQL truncates identifiers longer than 63 bytes, so give each long
generated constraint or foreign-key name an explicit short name in the schema,
the SQL and the snapshot.

## First release

A new project has no `api` function and no Drizzle journal. The lane then reads
`previousApiSha` as `none`, and the guard reads the missing
`drizzle.__drizzle_migrations` table as an empty history, so every migration is
pending. The guard refuses `none` with `serving_function_missing` once any
migration is applied, so the first release is one `migrate-deploy` that applies
every migration and then creates `api`. There is no migrate-only run, and a
second run cannot name a previous API. In this order:

1. Provision the roles and passwords as [Staging database](#staging-database) describes.
   Do not run `pnpm run db:migrate` against the project, because the lane
   applies the migrations.
2. Install the session-check helper from
   [account setup](ACCOUNT_SYNC_SETUP.md#live-auth-session-privileges). It needs
   only the `justgo_runtime` role, and the candidate's `/ready` probe needs it.
3. Run the `secrets` operation, and set the `SUPABASE_*` function secrets the
   lane refuses. With no `api` it probes nothing.
4. Review the pending SQL, then dispatch `migrate-deploy` with the printed plan
   digest. Its recovery attestation names
   `"previousApiSha": "none"`. The receipt names `previousApiSha` `none` and no
   previous version.
5. Schedule the identity retention job. As `postgres`, run
   [`apps/api/scripts/beta-identity-retention.sql`](../../apps/api/scripts/beta-identity-retention.sql)
   once in the SQL editor. It needs the migrated function, so it runs after the
   release. It enables `pg_cron` and schedules the job that
   [TESTFLIGHT_BETA.md](TESTFLIGHT_BETA.md#identity-retention-job) describes, and
   its last query shows `justgo-identity-retention` at `17 * * * *`.

If that run fails after its migrations commit, the project holds migrations and
no `api`, and the lane refuses every later run with `serving_function_missing`.
Recovering it is operator work outside the lane, so bring it to Anthony.

## Pending migrations and recovery evidence

Choose `migrate-deploy` only after you review the exact pending SQL and its printed
plan digest. A failed code-only run may print that plan. It does not authorize
migrations. Provider-owned Auth helpers, role provisioning and retention-job SQL
stay separate operator work. Never route arbitrary SQL or `supabase db push`
through this lane.

`migrate-deploy` requires the matching `migration_plan_sha256` and an
owner-reviewed `STAGING_RECOVERY_ATTESTATION`. `apps/api/scripts/staging-release-guard.ts`
checks its fields and the 24-hour freshness window. Never create placeholder
approval values or infer its booleans from a successful upload.

No waiver replaces this recovery proof. A test-data waiver stood in for it
from 2026-11-12, while backups were paused, and was retired at the production
cutover, because the project becomes production at the free launch and holds
real journals from then on. The guard refuses a
proof that names any `kind`, including `test-data-waiver`.

The pre-migration backup runs from `main` against the hosted prefix. A hosted
database lags `main` by the pending migrations, and the backup accepts a history
that is a strict prefix of the reviewed journal
([Cloudflare backups](CLOUDFLARE_BACKUPS.md#implemented-boundary)). Each receipt
names the applied prefix as `migrationTag` and `migrationDigest`. That digest
is the plan's history digest, and the attestation carries it as
`backupMigrationDigest`. The guard refuses an attestation whose backup digest
is not this plan's history, so a backup taken before or after another migration
cannot back it (#616).

Encrypted R2 database and ledger receipts and the isolated restore in
[Cloudflare backups](CLOUDFLARE_BACKUPS.md) supply evidence for this attestation
once the actual arrangement is accepted. The
[restore checklist](CLOUDFLARE_BACKUPS.md#restore-checklist) remains the
reopening boundary. An hourly ledger copy cannot cover deletions or revocations
made after it, so a current writer-fenced ledger must cover application and Auth
changes. If that state cannot be recovered, keep restored writers closed.

Synthetic app and Auth rehearsal does not prove restoration of the real Supabase
Auth schema, ACLs, roles, extensions or providers. Open recovery gates block
pending hosted migrations. They do not block a code-only release when live
migration history already matches.

## Two-release migrations

`migrate-deploy` applies every pending migration and only then deploys `api`, so
the API it replaces serves against the new schema until the deploy finishes. A
migration that drops, renames or narrows something the serving API reads would
break it for that window. Ship such a change in two releases:

1. **Release 1** carries code that stops reading the column, and any pending
   migrations the old API still works with. Its journal has no drop. It is a
   code-only `deploy`, or a `migrate-deploy` when other migrations are pending.
2. **Release 2** carries the drop migration in its own `migrate-deploy`, once
   release 1 serves `api`.

Keep the drop off `main` until release 1 serves, because the next release takes
every journal entry on `main`. Its PR waits unarmed, and the Drizzle schema keeps
declaring the unused column so the snapshot matches the journal. List the column
in `retiringColumns` in `apps/api/tests/db/migration-metadata.test.ts`, which
fails while any API source or release script names it. The drop's PR removes the
entry, and that test fails until it does. Before you open the drop's PR, check
that its journal `when` still follows the newest entry on `main`.

Migration `0034_drop_challenge_duration.sql` was the first one. #671 stopped
reading `justgo.challenges.duration_seconds`, and 0034 drops it in the release
after that code serves (gate #697).

## Failures and uncertain outcomes

<a id="candidate-and-promotion-safeguards"></a>

A failed candidate deploy or probe leaves `api` unchanged. A lost deploy response
reports `STAGING_SUPABASE_DEPLOY_UNCONFIRMED`. Rerun the same tag: the lane reads
the serving SHA first and returns `unchanged` when the release already reached
`api`. A lost database lease aborts the run before `api` changes.

A failure after the `api` deploy, such as a failed probe or readback, leaves `api`
on the new bundle. Inspect the function version and public health and readiness
before you decide. Roll back with the previous tag only when no migration ran.

The optional `x-justgo-startup-stage` header names only where startup failed. It
identifies a boundary, not the cause.

Pending migrations may already be committed when the deploy fails. Keep old and
new compatibility and repair forward. Never downgrade the schema, restore a
snapshot or roll back traffic across a schema change automatically. Any
separately approved repair keeps accepted writes and the current deletion and
revocation state.

API errors go to the US-region Sentry project `anthony-corp` / `justgo-api`, with
delivery off until gate #93 passes. Full-workload latency and CPU, DPA and privacy
suitability, old-build retirement and device acceptance remain open
[`gate` issues](https://github.com/anthonyyoo24/justgo/issues?q=label%3Agate).
Local release tests do not close them.
