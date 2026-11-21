# Terms of Use — billing candidate

<!-- legal-version: terms-billing-candidate -->
<!-- publication-status: owner-review-required -->
<!-- effective-date: pending -->

**Billing candidate, awaiting Anthony's review (Phase 16, [paid subscriptions](../implementation-plan/phase-16-billing.md)).** This file is the full proposed Terms of Use for paid billing: the published `2026-11-15-us-east-2` in [TERMS_DRAFT.md](TERMS_DRAFT.md), plus one new **Subscriptions** section after **Your account**. Every other section keeps the published text. It is drafting, not legal advice, and it is not approved or published. The legal site does not build it, because `scripts/release/check-beta.mjs` and `sites/legal/build.test.mjs` pin the draft, so beta builds keep working while it waits. It goes with the billing Privacy candidate from PR #579 and publishes only with billing, together with that notice. On approval, copy this file over the draft and drop this paragraph, give it a dated `<yyyy>-<mm>-<dd>-us-east` version under [Recording an approval](APPROVALS.md#recording-an-approval), move the candidate test in `sites/legal/build.test.mjs` to the draft, and delete this file.

The section names no price, plan length or trial length on purpose. The paywall and Apple's purchase sheet show those, and Superwall can test paywall versions. On November 21, 2026, Anthony asked to model the section on a comparable subscription app's short wording and leave the rest to Apple: "Let's just model ours after them." He approved this text that day ("Yes, apply it"), which is a go to put it on this PR, not a publication approval.

The published text, `2026-11-15-us-east-2`, follows. This is the plain-language Terms from Phase 13A PR 5 ([one journal per phone](../implementation-plan/one-person-phone.md)), rewritten at Anthony's request on November 15, 2026. It matches the behavior that PRs #494 and #497 shipped: import works without sign-in, and every sign-in brings the phone's journal into that account. At Anthony's request the same day, the public Terms no longer describe a free beta, and the beta section is removed with nothing added in its place. Anthony approved the text on its PR on November 15, 2026: "ok soudns good the docs are ready to go". He gave the go to publish it the same day ("publish it now"), and it took effect and was published on November 15, 2026, together with the plain-language Privacy Policy. Later on November 15, Anthony asked to rename the Settings → Data row "Download my data" to "Export data" and then to "do both the icon swap and republish" (`2026-11-15-us-east-2`). Only that row name and "download" in the content licence changed. `2026-11-15-us-east` replaced `2026-11-14-us-east`, effective November 14, 2026, which dropped the operator's name and province, and Git history keeps that text. The focused review of the October 25 Terms retained the public wording without adding arbitration, liability caps or a new forum. The effective date is the document publication date. The [approval record](APPROVALS.md) lists approved versions. Provider, regional and signed-release conditions stay open as `gate` issues; document publication does not close them. Paid billing is inactive and needs its separate offer/terms update before paid launch.

<!-- public:start -->

# Terms of Use

## About JustGO

JustGO is an app for adults aged 18 and older. It offers everyday social challenges, a timer, optional feelings and reflections, and a private record of your activity.

These terms govern your use of JustGO and its optional account service. By using JustGO, you agree to these terms. If you do not agree, do not use the app. Questions? Email [anthonyyoo24@gmail.com](mailto:anthonyyoo24@gmail.com).

## Using JustGO

You must be at least 18 to use JustGO. Choose challenges that suit your circumstances and respect other people’s boundaries. JustGO does not provide medical advice, diagnosis, treatment or emergency services.

## The app license

[Apple’s standard End User License Agreement](https://www.apple.com/legal/internet-services/itunes/dev/stdeula/) governs your license to the iOS app. These terms add to it for the JustGO service and account. If they conflict about the app license, Apple’s agreement governs. Nothing here takes away consumer or privacy rights protected by law.

## Your account

You can use JustGO without signing in, and your journal stays on your phone. You can sign in with Apple or Google to sync it. When you sign in, the journal on this phone is saved to that account. Signing out keeps your journal on this phone.

Keep your phone and your Apple or Google account secure. Don’t use someone else’s account or interfere with the service’s security.

## Subscriptions

Starting a challenge needs a JustGO Pro subscription. You buy and manage it through Apple, under Apple’s terms. Apple handles payment, renewal, cancellation and refunds. We never see your billing details and can’t issue refunds. To cancel, use your iPhone Settings. Pro lasts until the end of the period you paid for. Deleting the app or your account doesn’t cancel the subscription. We may change prices from time to time.

## Your content

Your journal and reflections remain yours. You allow JustGO to process them to save, show, sync, export, import and delete them as you ask, on your phone and through the account or iCloud Sync you choose. The [Privacy Policy](/privacy/) explains how.

## Your data

- **iCloud Sync** is optional and off by default. It keeps a private copy in your Apple account.
- **Export data** creates a restorable snapshot of your history, journal and preferences. The file isn’t password protected, so keep it somewhere safe.
- **Import data:** You can import a JustGO backup file without signing in. Its entries are added to the journal on this phone.
- **Delete all my data** removes your journal from this phone, from your account when you’re signed in, and from the app’s iCloud copy. Your account stays open.
- **Delete account** closes your account and removes its journal from our servers, this phone and the app’s iCloud copy. It does not delete your Apple or Google account or cancel an Apple subscription.

Files you saved elsewhere stay under your control. Anything that wasn’t synced or saved in a file can be lost if you lose your phone, remove the app or clear its data.

## Availability

Saving and syncing depend on your network, device and our providers. We may change or interrupt the service for security, maintenance or operational reasons, and we will give any notice the law requires.

## Changes and contact

We post updated terms at this address and give any notice or choice the law requires for material changes. The [Privacy Policy](/privacy/) explains how we handle your information. Email [anthonyyoo24@gmail.com](mailto:anthonyyoo24@gmail.com) with any question about these terms.
<!-- public:end -->
