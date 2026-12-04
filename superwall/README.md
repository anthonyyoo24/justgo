# JustGO paywalls (Superwall Framework)

`paywalls/justgo-pro` is the PW 3 and PW 4 paywall written with the
[Superwall Framework](https://superwall.com/docs/framework). One page draws
both boards: the content (PW 3) scrolls under a pinned plan sheet (PW 4). It
is a hard paywall with no close button and no sign-in link. The challenge is
60 days long, and the app may pass `start_date` (an ISO day) as a placement
parameter. Without it the finish date counts from today.

Prices come from the App Store at runtime. Until this project is linked to the
Superwall app, the studio has no products, so the page shows the offer's
prices as stand-ins: Yearly $59.99 ($5.00/mo) with a 7-day free trial, and
Monthly $9.99.

This folder is its own pnpm project, outside the root workspace, with its own
lockfile. Its `pnpm-workspace.yaml` makes it a workspace root of its own and
records the build-script decisions, so the root install never reads it.

```bash
cd superwall && pnpm install --frozen-lockfile
pnpm run typecheck
pnpm exec superwall dev                   # studio on http://localhost:6100, no login needed
pnpm exec superwall build --platform ios  # local snapshot, no network
```

`superwall login`, `push`, `promote` and `publish` reach Superwall, so only
Anthony runs them. `superwall push` writes `superwall.lock`, which is committed.
