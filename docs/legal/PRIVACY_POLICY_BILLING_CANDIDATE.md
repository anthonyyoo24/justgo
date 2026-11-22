# Privacy Policy — free beta

<!-- legal-version: privacy-billing-candidate -->
<!-- publication-status: owner-review-required -->
<!-- effective-date: pending -->
<!-- diagnostics-scope: essential-errors-only -->
<!-- deployment-host: cloudflare -->

**Billing candidate, awaiting Anthony's review (Phase 16, [P16-12](../implementation-plan/phase-16-billing.md)).** This file is the full proposed Privacy Policy for paid billing: the published `2026-11-15-us-east-3` in [PRIVACY_POLICY_DRAFT.md](PRIVACY_POLICY_DRAFT.md), plus Apple subscriptions, the purchase records the JustGO API keeps, the anonymous server account each guest gets ([P16-13](../implementation-plan/phase-16-billing.md) in #580 and P16-14 in #585), and Superwall, named as the provider that shows the subscription screen and records purchases at the `superwallOnly` tracking level. Every other section keeps the published text. On November 21, 2026, Anthony asked to cut the subscription wording to the short form a comparable subscription app uses ("Let's just model ours after them") and approved the shorter Subscriptions section that day ("Yes, apply it"). That is a go for this candidate, not a publication approval. On November 22, 2026, the Subscriptions section was lengthened to list what Superwall receives, from [Billing and Superwall](DATA_INVENTORY.md#billing-and-superwall), and to say that it records how the subscription screen is used. Anthony has not reviewed that change. It is not approved or published, and the legal site does not build it. It sits beside the draft because `scripts/release/check-beta.mjs` and its test require the draft to be the notice `betaPrivacyVersion` names, so beta builds keep working while it waits. Publish it only with billing, and only once P16-11 asks Superwall to delete an account's data on Delete account, the Superwall dashboard keeps the integrations listed in [Billing and Superwall](DATA_INVENTORY.md#billing-and-superwall) off, and Anthony has accepted Superwall's DPA. The line on unused anonymous accounts names no period, because their cleanup (P16-15, #582) and its schedule (gate #581) are not set. Name the period there once they are. The line that a subscription moves to an account you already had holds only once P16-9 wires the guest purchase move after sign-in (`setGuestPurchaseMover`); until then it moves only when that account sends the purchase for verification again. On approval, copy this file over the draft and drop this paragraph, give it a dated `<yyyy>-<mm>-<dd>-us-east` version under [Recording an approval](APPROVALS.md#recording-an-approval), point `betaPrivacyVersion` at it, move the candidate pins in `sites/legal/build.test.mjs` and `scripts/quality/policy-copy.test.mjs` to the draft, and delete this file.

The published text, `2026-11-15-us-east-3`, is the plain-language notice from Phase 13A PR 5 ([one journal per phone](../implementation-plan/one-person-phone.md)). At Anthony's request on November 15, 2026, it rewrites the public text by what is collected, why, who receives it, how long it is kept, your choices and contact. It also matches the behavior that PRs #494 and #497 shipped: import works without sign-in, and every sign-in brings the phone's journal into that account. Detail the shorter text leaves out stays in [DATA_INVENTORY.md](DATA_INVENTORY.md#detail-the-public-notices-leave-out). Anthony approved the text on its PR on November 15, 2026: "ok soudns good the docs are ready to go". He gave the go to publish it the same day ("publish it now"), and it took effect and was published on November 15, 2026. It replaced `2026-11-14-us-east`, the U.S. region notice published November 14, 2026, whose [conditions](SUPABASE_NOTICE_REVIEW.md#us-region-candidate) still hold, and Git history keeps that text. The Terms publish with it. Later on November 15, Anthony asked to drop "free beta" from the opening (`2026-11-15-us-east-2`): "it should not include free beta. I thought you removed that." and then "start it". Only that sentence changed, and the Terms keep `2026-11-15-us-east`. Later still on November 15, Anthony asked to rename the Settings → Data row "Download my data" to "Export data" and then to "do both the icon swap and republish" (`2026-11-15-us-east-3`). Only the name of that row and "a new download" changed, and the Terms changed the same way as `2026-11-15-us-east-2`. The static site renders only the marked public block; review metadata remains internal. See [APPROVALS.md](APPROVALS.md).

<!-- public:start -->

# Privacy Policy

JustGO is an app for adults aged 18 and older. It offers everyday challenges and keeps a private journal of your activity. This policy explains what information JustGO collects, why we use it, who receives it, how long we keep it and the choices you have.

We do not sell your personal information or share it for advertising. JustGO has no ads and no general product analytics. Superwall, which shows our subscription screen, records how that screen is used, as the Subscriptions section below explains. Questions? Email [anthonyyoo24@gmail.com](mailto:anthonyyoo24@gmail.com).

## Information we collect

**Your journal.** The challenges you complete, the venue category you pick, dates, times and time zones, and any feelings and reflections you write. A venue is a category, not a GPS location. Feelings and reflections are optional. If an entry changes on two devices, JustGO keeps both versions so your writing isn't overwritten.

**Sign-in information.** If you sign in with Apple or Google, our sign-in service receives an account identifier, sign-in tokens and the information Apple or Google supply, which may include an email address or basic profile information. Before you sign in, our sign-in service gives you an anonymous account with its own identifier and sign-in tokens, and no name or email.

**Error reports.** App versions with crash reporting enabled send us a limited technical report when the app crashes or hits an error, including before you sign in. A report includes the type of error, where in the code it happened, the app and system versions and the time. When our server hits an error, it sends a similar report with a request identifier and an error code. Reports never include your journal, feelings, email, account or device identifiers, or sign-in tokens. On iPhone, the original crash details can stay on your phone until the next launch, before JustGO filters what it sends.

**Connection information.** Our hosting providers receive ordinary connection information, such as your IP address, the page or request, and browser or device details. Our server logs record each request's method, path, status and timing. They do not record request bodies, sign-in tokens or journal text.

**Support emails.** If you email us, we receive your address and whatever you choose to send.

**Settings on your phone.** Your last venue, challenge order, current card, Haptics and Reduce Motion stay on your phone and are not synced.

## Where your journal is kept

You choose where your journal goes:

- **On your phone.** Without sign-in, your journal stays on your phone unless you turn on iCloud Sync or save or share a data file. JustGO still creates an anonymous account on our servers, so you can buy and restore a subscription. It holds an account identifier, your sign-in sessions and your subscription, and none of your journal.
- **In your JustGO account.** Before signing in with Apple or Google, we explain that your history and journal synchronize through JustGO's cloud service. When you sign in, the journal on this phone is saved to that account and syncs across your signed-in devices. Your anonymous account becomes that JustGO account and keeps its subscription. If you sign in to an account you already had, your subscription moves to that account instead. Signing out keeps your journal on this phone.
- **In your iCloud.** iCloud Sync is a separate choice in Settings → Data, off by default. It syncs your journal through a private CloudKit database in your Apple account, with or without a JustGO account. Turning it off stops syncing but does not erase the iCloud copy.
- **In files you save.** Export data creates a file you can save wherever you choose. The file is readable and not password protected by JustGO, so keep it somewhere safe.

Our servers and database are in the United States. We store your account, history, journal and sign-in information there, where U.S. courts, law enforcement and national security authorities may access it under U.S. law. Our service providers may also process information in other countries, under those countries' laws.

## Subscriptions

Apple handles payment. We never receive your card or Apple account details. Superwall, our service provider, shows the subscription screen, records how you use it and records your purchases. Superwall receives:

- **An account identifier:** your JustGO account's identifier, including your anonymous account's, or a random identifier while the phone has neither.
- **Device details:** a Superwall device identifier, the app's identifier for your device, your phone model, system and app versions, JustGO's app identifier, install date, language, locale, region, currency, time zone, network type, light or dark mode, text size and Low Power Mode settings, whether Apple Pay is available, and your IP address.
- **How you use the subscription screen:** when it opens and closes, when you decline, and when a purchase or restore starts, succeeds or fails, plus when the app opens or starts a new session and how often you've seen the screen.
- **Your purchases:** your subscription status and purchases, and the renewals, cancellations and refunds Apple reports.

Superwall uses this to show the subscription screen, check your subscription and tell us how the screen performs. It gets no journal entries or email and isn't used for ads.

## How we use information

We use your information to save and show your journal, sync the copies you choose, sign you in, provide and check your subscription, create and import the files you ask for, fix crashes and errors, prevent abuse and answer your emails. We do not use your journal for ads or analytics.

## Who receives it

Apple and Google provide Sign in with Apple and Sign in with Google. Apple also provides iCloud Sync, the secure storage on your iPhone that keeps you signed in, and your subscription's payments. Superwall shows the subscription screen and records how it's used and your purchases, as described above.

We also use service providers that host our servers and database, store our encrypted backups, process error reports, host our support email and host these legal pages. These pages have no analytics or tracking cookies.

JustGO and its service providers can process synchronized account content, including feelings and reflections. JustGO is not end-to-end encrypted. A file you save to Files, iCloud Drive or another place is handled under that place's own rules. We may disclose information when the law requires it.

## How long we keep it

- **Your journal on your phone:** until you delete it or remove the app's data.
- **Your account and its journal:** until you use Delete all my data or Delete account.
- **Your anonymous account:** until you sign in, when it becomes your JustGO account, or until you use Delete all my data, which deletes it and starts a new one. If you sign in to an account you already had, the anonymous account is no longer used and stays until we remove unused anonymous accounts.
- **Backups:** our encrypted backups are deleted about a week after they're made. If we ever restore one, we make sure deleted data stays deleted.
- **Error reports:** for the period set with our error-reporting provider. Reports carry no account identifier, so deleting your account can't find them. Email us the time and app version if you want us to look for one.
- **Server logs:** for a limited period set by our service plan.
- **Subscription records:** we keep each subscription's record, with its Apple transaction identifiers, plan, dates and refunds, after it ends and after you delete your account. It keeps a subscription from ever passing to another account and lets us answer billing questions. It contains no journal content.
- **Superwall:** while we use Superwall, unless we ask it to delete your information sooner. When you delete your account, we ask Superwall to delete its information about you. Delete all my data does the same for an anonymous account. Superwall deletes it about 25 days later. It keeps some purchase records, such as revenue amounts and dates, with your identifiers removed.
- **Support emails:** 12 months, unless your request is still open or the law requires longer.
- **Security records:** after a deletion, we keep a small record, such as account identifiers and dates, so deleted data and revoked sign-ins can't come back. It contains no journal content.

Our providers' own backups follow their retention schedules.

## Your choices and rights

- Use JustGO without signing in, skip feelings and reflections, and keep iCloud Sync off.
- **Export data** (Settings → Data) creates a file with your history, journal and preferences. Each file is a snapshot, so later changes need a new export.
- **Import data** (Settings → Data) shows a preview before you confirm. You can import a JustGO backup file without signing in. Its entries are added to the journal on this phone, and sync to your account when you’re signed in.
- **Delete all my data** (Settings → Data) removes your journal from this phone, from your account when you're signed in, and from the app's iCloud copy. A signed-in account stays open. Before you sign in, it also deletes your anonymous account and starts a new one.
- **Delete account** (Settings → Account) closes your account, removes its sign-in, and removes its journal from our servers, this phone and the app's iCloud copy. It does not delete your Apple or Google account or cancel an Apple subscription.
- **Cancel your subscription** in your Apple account's subscription settings. The Delete account screen links to them. Deleting the app, your journal or your account does not cancel it.

Files you saved elsewhere stay yours to keep or delete. Deleting the app does not close your account. Losing your phone or removing the app can lose anything that wasn't synced or saved in a file.

You can also email [anthonyyoo24@gmail.com](mailto:anthonyyoo24@gmail.com) to access, correct or delete your information, or to ask how we use it. We may need to confirm that a request is about your account, but we will never ask for a password or sign-in token. Depending on where you live, you may also have the right to move your data, restrict or object to processing, withdraw consent or complain to a privacy regulator.

## Keeping your data safe

We use protected connections and access controls, and your phone keeps sign-in tokens in its secure storage. No system is perfectly secure. Keep your phone, your Apple or Google account and your downloaded files safe, and never email us a password or sign-in token.

## Age

JustGO is for adults aged 18 and older. We don't ask for a birth date. If you believe someone under 18 has used JustGO, contact us so we can review it.

## Changes

We post updates to this policy at this address. Before we collect anything new, such as analytics, we will update this policy and ask for any permission the law requires.

## Contact

Email [anthonyyoo24@gmail.com](mailto:anthonyyoo24@gmail.com) with any privacy question or request.
<!-- public:end -->

## Distribution conditions

Before external beta distribution, verify the actual provider arrangements for private-content processing; managed Auth account/profile retention and deletion; CloudKit container, Apple-account isolation and purge behavior; signed-iPhone token/SQLite/temporary-file protection; Files/picker restore; support procedure; regional notice requirements; and actual hosted cutover. Earlier completion-only clearance does not cover this processing. Do not invent provider agreements, backup expiry, end-to-end encryption or deployed behavior. Update the public policy if the verified arrangements change its disclosures. Future analytics needs its own notice and activation gate. Paid billing's notice is the candidate above, which publishes only under the conditions its review note lists.
