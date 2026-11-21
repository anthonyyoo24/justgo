import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildSite,
  parseDocument,
  renderMarkdown,
  renderSite,
} from './build.mjs';

const version = 'privacy-preview-v1';
const termsVersion = 'terms-preview-v2';
const source = ({
  title = 'Privacy Policy',
  body = 'Saved information stays private.',
  legalVersion = version,
  status = 'owner-review-required',
  effectiveDate = 'pending',
} = {}) => `# Internal review document
<!-- legal-version: ${legalVersion} -->
<!-- publication-status: ${status} -->
<!-- effective-date: ${effectiveDate} -->
Private reviewer notes must never be published.
<!-- public:start -->
# ${title}

${body}
<!-- public:end -->
More private review instructions.
`;

function sources() {
  return {
    privacySource: source(),
    termsSource: source({
      title: 'Terms of Use',
      legalVersion: termsVersion,
      body: 'Read our [Privacy Policy](PRIVACY_POLICY_DRAFT.md).',
    }),
  };
}

test('extracts only the public block and treats its version as an independent document label', () => {
  const document = parseDocument(source());
  assert.equal(document.version, version);
  assert.equal(document.status, 'owner-review-required');
  assert.equal(document.effectiveDate, 'pending');
  assert.match(document.html, /<h1>Privacy Policy<\/h1>/);
  assert.doesNotMatch(
    document.html,
    /Internal review|reviewer notes|instructions/,
  );
  assert.equal(
    parseDocument(source({ legalVersion: 'another-document-v4' })).version,
    'another-document-v4',
  );
  for (const legalVersion of ['', 'x'.repeat(81), 'not a label', '<script>'])
    assert.throws(() => parseDocument(source({ legalVersion })));
});

test('rejects missing, duplicate and reversed public blocks or ambiguous metadata', () => {
  const valid = source();
  for (const invalid of [
    valid.replace('<!-- public:start -->', ''),
    valid.replace('<!-- public:end -->', ''),
    valid + '<!-- public:start -->',
    valid + '<!-- public:end -->',
    '<!-- public:end -->' + valid,
    valid.replace('<!-- public:start -->', '<!-- public:end -->'),
  ])
    assert.throws(() => parseDocument(invalid), /public content block/);
  assert.throws(
    () => parseDocument(valid + `<!-- legal-version: ${version} -->`),
    /Exactly one legal-version/,
  );
  assert.throws(
    () => parseDocument(valid.replace('publication-status:', 'status:')),
    /Exactly one publication-status/,
  );
});

test('rejects empty public sections, review notes, placeholders and extra titles', () => {
  for (const body of [
    '[REVIEW: settle this]',
    '[Set when published]',
    'TODO: decide this',
    '<!-- internal review -->',
  ])
    assert.throws(
      () => parseDocument(source({ body })),
      /exclude review notes and placeholders/,
    );
  assert.throws(
    () => parseDocument(source({ body: '# Another title' })),
    /exactly one document title/,
  );
  assert.throws(
    () => parseDocument(source().replace('# Privacy Policy', '')),
    /exactly one document title/,
  );
  assert.throws(
    () => parseDocument(source({ status: 'ready' })),
    /Unrecognized legal publication status/,
  );
});

test('escapes raw HTML and renders only supported safe inline links and bold text', () => {
  const html = renderMarkdown(
    '# A & B\n\n<script>alert("x")</script> and **private** information.\n\n[Policy](/privacy/) and [Apple](https://www.apple.com/legal/) and [Email](mailto:privacy@example.test).',
  );
  assert.match(html, /<h1>A &amp; B<\/h1>/);
  assert.match(html, /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;/);
  assert.match(html, /<strong>private<\/strong>/);
  assert.match(html, /href="\/privacy\/"/);
  assert.match(html, /href="https:\/\/www.apple.com\/legal\/"/);
  assert.match(html, /href="mailto:privacy@example.test"/);
  assert.doesNotMatch(html, /<script>/);
  for (const destination of [
    'javascript:alert(1)',
    'data:text/html,hello',
    'http://example.test',
    '//example.test',
    'https://user:secret@example.test',
    'DATA_INVENTORY.md',
    'file:///private/content',
    'mailto:privacy@example.test?body=secret',
  ])
    assert.throws(
      () => renderMarkdown(`[Unsafe](${destination})`),
      /Unsupported public legal link/,
    );
});

test('renders paragraphs, headings and flat lists without accepting unsupported Markdown', () => {
  const html = renderMarkdown(
    '# Document\n\nFirst line\nsecond line.\n\n## Choices\n\n- First\n- Second\n\n### Steps\n\n1. Open\n2. Save',
  );
  assert.match(html, /<p>First line second line\.<\/p>/);
  assert.match(html, /<ul>\n<li>First<\/li>\n<li>Second<\/li>\n<\/ul>/);
  assert.match(html, /<ol>\n<li>Open<\/li>\n<li>Save<\/li>\n<\/ol>/);
  for (const body of [
    '#### Too deep',
    '```js',
    '| Table |',
    '> Quote',
    '  - Nested',
  ])
    assert.throws(() => renderMarkdown(body), /Unsupported Markdown/);
});

test('fails closed for production until both source documents record actual approval and valid dates', () => {
  assert.throws(
    () => renderSite({ ...sources(), production: true }),
    /requires explicit owner approval and an effective date/,
  );
  const approvedPrivacy = source({
    status: 'owner-approved',
    effectiveDate: '2026-10-18',
  });
  assert.throws(
    () =>
      renderSite({
        ...sources(),
        privacySource: approvedPrivacy,
        production: true,
      }),
    /requires explicit owner approval and an effective date/,
  );
  for (const effectiveDate of ['pending', '2026-02-30', '18 October 2026'])
    assert.throws(() =>
      parseDocument(source({ status: 'owner-approved', effectiveDate }), true),
    );
  // These are synthetic parser fixtures, not approvals of repository documents.
  const output = renderSite({
    privacySource: approvedPrivacy,
    termsSource: source({
      title: 'Terms',
      legalVersion: termsVersion,
      status: 'owner-approved',
      effectiveDate: '2026-10-18',
    }),
    production: true,
  });
  for (const html of output.values()) {
    assert.doesNotMatch(
      html,
      /Owner review candidate|Text approved|noindex,nofollow/,
    );
    assert.match(html, /<html lang="en">/);
  }
});

test('generates only Privacy and Terms documents, with Privacy at the base address and no landing page or top tabs', () => {
  const output = renderSite(sources());
  assert.deepEqual(
    [...output.keys()],
    ['index.html', 'privacy/index.html', 'terms/index.html'],
  );
  const destinations = new Set([
    '/privacy/',
    '/terms/',
    '/styles.css',
    '#content',
  ]);
  assert.equal(output.get('index.html'), output.get('privacy/index.html'));
  assert.equal(new Set(output.values()).size, 2);
  for (const html of output.values()) {
    assert.match(html, /noindex,nofollow/);
    assert.match(html, /Skip to content/);
    assert.match(html, /<main id="content" tabindex="-1">/);
    assert.doesNotMatch(
      html,
      /<script|<iframe|<form|src="https?:|JustGO legal documents|For support or privacy questions|class="document-links"/i,
    );
    const header = /<header\b[^>]*>([\s\S]*?)<\/header>/.exec(html)?.[1];
    assert.ok(header);
    assert.match(header, /JustGO/);
    assert.match(
      header,
      /<img class="brand-mark" src="\/assets\/justgo-mark\.png" width="425" height="234" alt="">/,
    );
    assert.deepEqual(
      [...html.matchAll(/<img\b[^>]*src="([^"]+)"/g)].map((match) => match[1]),
      ['/assets/justgo-mark.png'],
    );
    assert.match(html, /img-src 'self'/);
    assert.doesNotMatch(header, /<nav|<a\b/);
    for (const [, href] of html.matchAll(/href="([^"]+)"/g))
      assert.ok(destinations.has(href), `Unexpected destination: ${href}`);
  }
  assert.match(output.get('privacy/index.html'), /<h1>Privacy Policy<\/h1>/);
  assert.match(output.get('terms/index.html'), /<h1>Terms of Use<\/h1>/);
  assert.match(output.get('terms/index.html'), /href="\/privacy\/"/);
});

test('builds a self-contained reader with the original brand asset on every document route', async (context) => {
  const outputDirectory = await mkdtemp(
    path.join(os.tmpdir(), 'justgo-legal-'),
  );
  context.after(() => rm(outputDirectory, { recursive: true, force: true }));
  await buildSite({ outputDirectory });
  assert.deepEqual((await readdir(outputDirectory)).sort(), [
    'assets',
    'index.html',
    'privacy',
    'styles.css',
    'terms',
  ]);
  const original = await readFile(
    new URL('../../apps/mobile/assets/brand/justgo-mark.png', import.meta.url),
  );
  assert.deepEqual(
    await readFile(path.join(outputDirectory, 'assets/justgo-mark.png')),
    original,
  );
  for (const route of [
    'index.html',
    'privacy/index.html',
    'terms/index.html',
  ]) {
    const html = await readFile(path.join(outputDirectory, route), 'utf8');
    assert.match(html, /src="\/assets\/justgo-mark\.png"/);
    assert.match(html, /style-src 'self'; img-src 'self'/);
  }
});

test('keeps review status, version labels and effective-date metadata out of rendered pages while retaining publication checks', () => {
  const approvedPrivacy = source({ status: 'owner-approved' });
  const approvedTerms = source({
    title: 'Terms of Use',
    legalVersion: termsVersion,
    status: 'owner-approved',
  });
  const approvedSources = {
    privacySource: approvedPrivacy,
    termsSource: approvedTerms,
  };
  const output = renderSite(approvedSources);
  const mixed = renderSite({ ...sources(), privacySource: approvedPrivacy });
  for (const rendered of [output, mixed, renderSite(sources())])
    for (const html of rendered.values()) {
      assert.match(html, /noindex,nofollow/);
      assert.doesNotMatch(
        html,
        /Text approved|Local preview|Not published|Owner review candidate|awaiting review|pending owner review|Effective date|privacy-preview-v1|terms-preview-v2|review-banner|document-meta/i,
      );
    }
  assert.throws(
    () => renderSite({ ...approvedSources, production: true }),
    /requires explicit owner approval and an effective date/,
  );
});

test('repository public sources use document labels and exclude review records and per-user legal tracking claims', async () => {
  const [privacySource, termsSource] = await Promise.all([
    readFile(
      new URL('../../docs/legal/PRIVACY_POLICY_DRAFT.md', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL('../../docs/legal/TERMS_DRAFT.md', import.meta.url),
      'utf8',
    ),
  ]);
  const output = renderSite({ privacySource, termsSource });
  const readerSource = await readFile(
    new URL('./build.mjs', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(
    readerSource,
    /packages\/contracts|CURRENT_ACCEPTANCE|analyticsScopeVersion/,
  );
  for (const html of output.values())
    assert.doesNotMatch(
      html,
      /\[REVIEW|<!--|DATA_INVENTORY|LEGAL_REVIEW|public:start|acceptance record|accepted versions|account acceptance|acceptance time|launch-candidate|pending publication|Text approved|Local preview|Not published|document version|effective date appear above/i,
    );
  for (const [documentSource, status, effectiveDate, version] of [
    [privacySource, 'owner-approved', '2026-11-15', '2026-11-15-us-east-3'],
    [termsSource, 'owner-approved', '2026-11-15', '2026-11-15-us-east-2'],
  ]) {
    const document = parseDocument(documentSource);
    assert.equal(document.status, status);
    assert.equal(document.effectiveDate, effectiveDate);
    assert.equal(document.version, version);
  }
  const privacy = output.get('privacy/index.html');
  const terms = output.get('terms/index.html');
  assert.doesNotMatch(terms, /Canada|Ontario|Youngshin/);
  assert.match(privacy, /does not create a server account for you/);
  assert.match(privacy, /Before signing in with Apple or Google, we explain/);
  for (const page of [privacy, terms]) {
    assert.match(
      page,
      /When you sign in, the journal on this phone is saved to that account/,
    );
    assert.match(page, /Signing out keeps your journal on this phone\./);
    assert.match(
      page,
      /You can import a JustGO backup file without signing in\. Its entries are added to the journal on this phone/,
    );
    assert.match(page, /Delete all my data/);
    assert.match(page, /Delete account/);
    assert.match(page, /adults aged 18 and older/);
    // The Data row is named Export data since November 15, 2026.
    assert.match(page, /Export data/);
    assert.doesNotMatch(page, /Download my data/i);
  }
  // Anthony removed the free-beta wording from the Terms and then from the
  // Privacy opening (November 15, 2026).
  assert.doesNotMatch(privacy, /beta/i);
  assert.doesNotMatch(terms, /beta|eligible testers|paid/i);
  assert.deepEqual(
    [...terms.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((match) => match[1]),
    [
      'About JustGO',
      'Using JustGO',
      'The app license',
      'Your account',
      'Your content',
      'Your data',
      'Availability',
      'Changes and contact',
    ],
  );
  assert.doesNotMatch(
    `${privacy}${terms}`,
    /first successful sign-in|does not automatically copy|require sign-in to the same account|stays separate|different JustGO account|has not received that deletion|epoch|tombstone|receipt|transfer code|recovery key|legacy/i,
  );
  // Plain sections in the order Anthony asked for (November 15, 2026).
  const headings = (page) =>
    [...page.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((match) => match[1]);
  assert.deepEqual(headings(privacy), [
    'Information we collect',
    'Where your journal is kept',
    'How we use information',
    'Who receives it',
    'How long we keep it',
    'Your choices and rights',
    'Keeping your data safe',
    'Age',
    'Changes',
    'Contact',
  ]);
  assert.match(privacy, /private CloudKit database/);
  assert.match(privacy, /off by default/);
  assert.match(privacy, /Each file is a snapshot/);
  assert.match(privacy, /not password protected by JustGO/);
  assert.match(terms, /restorable snapshot/);
  assert.doesNotMatch(
    privacy,
    /Back up journal|Restore journal|Recover earlier journal|This export cannot be restored/,
  );
  assert.match(
    privacy,
    /We do not sell your personal information or share it for advertising\./,
  );
  assert.match(privacy, /product analytics is turned off/);
  assert.match(privacy, /App versions with crash reporting enabled send us/);
  assert.match(
    privacy,
    /Reports never include your journal, feelings, email, account or device identifiers, or sign-in tokens\./,
  );
  assert.match(privacy, /JustGO is not end-to-end encrypted\./);
  // Plain location and provider roles; the names stay in DATA_INVENTORY.md.
  assert.match(privacy, /Our servers and database are in the United States\./);
  assert.match(
    privacy,
    /where U\.S\. courts, law enforcement and national security authorities may access it under U\.S\. law/,
  );
  assert.match(
    privacy,
    /Our service providers may also process information in other countries, under those countries&#39; laws\./,
  );
  assert.match(
    privacy,
    /service providers that host our servers and database, store our encrypted backups, process error reports, host our support email and host these legal pages/,
  );
  assert.match(
    privacy,
    /Apple and Google provide Sign in with Apple and Sign in with Google\. Apple also provides iCloud Sync/,
  );
  assert.doesNotMatch(
    `${privacy}${terms}`,
    /Supabase|Cloudflare|Sentry|Vercel|Gmail|us-east|Virginia|Canada|Ontario|Youngshin|region closest|Privacy Commissioner|Workers|Hyperdrive/,
  );
  assert.match(privacy, /They do not record request bodies, sign-in tokens/);
  assert.match(
    privacy,
    /encrypted backups are deleted about a week after they&#39;re made/,
  );
  assert.match(privacy, /Support emails:<\/strong> 12 months/);
  // The dated sources publish together; either one without its date is refused.
  const undate = (dated) =>
    dated.replace(
      '<!-- effective-date: 2026-11-15 -->',
      '<!-- effective-date: pending -->',
    );
  for (const [privacy, terms] of [
    [undate(privacySource), termsSource],
    [privacySource, undate(termsSource)],
  ])
    assert.throws(
      () =>
        renderSite({
          privacySource: privacy,
          termsSource: terms,
          production: true,
        }),
      /explicit owner approval/,
    );
  const published = renderSite({
    privacySource,
    termsSource,
    production: true,
  });
  for (const html of published.values())
    assert.doesNotMatch(html, /noindex,nofollow/);
});

test('the U.S. region notice keeps the essential-errors scope and passes the production build once dated', async () => {
  const notice = await readFile(
    new URL('../../docs/legal/PRIVACY_POLICY_DRAFT.md', import.meta.url),
    'utf8',
  );
  const document = parseDocument(notice, true);
  assert.equal(document.status, 'owner-approved');
  assert.equal(document.effectiveDate, '2026-11-15');
  assert.equal(document.version, '2026-11-15-us-east-3');
  assert.match(notice, /^<!-- diagnostics-scope: essential-errors-only -->$/m);
  // Without its effective date the same text is refused in production.
  assert.throws(
    () =>
      parseDocument(
        notice.replace('effective-date: 2026-11-15', 'effective-date: pending'),
        true,
      ),
    /effective date/,
  );
  assert.match(document.html, /App versions with crash reporting enabled/);
  assert.match(
    document.html,
    /When our server hits an error, it sends a similar report/,
  );
  assert.match(document.html, /United States/);
  assert.match(
    document.html,
    /the original crash details can stay on your phone/,
  );
  assert.match(document.html, /product analytics is turned off/);
  assert.doesNotMatch(
    document.html,
    /ordinary automatic crash reporting are disabled/,
  );
});

// P16-12: the paid-billing Privacy candidate waits for Anthony's approval in its
// own file. When it replaces the draft, move these checks to the draft test.
test('the billing Privacy candidate names Superwall, stays unapproved and publishes only once approved and dated', async () => {
  const [candidate, termsSource] = await Promise.all([
    readFile(
      new URL(
        '../../docs/legal/PRIVACY_POLICY_BILLING_CANDIDATE.md',
        import.meta.url,
      ),
      'utf8',
    ),
    readFile(
      new URL('../../docs/legal/TERMS_DRAFT.md', import.meta.url),
      'utf8',
    ),
  ]);
  const document = parseDocument(candidate);
  assert.equal(document.status, 'owner-review-required');
  assert.equal(document.effectiveDate, 'pending');
  assert.equal(document.version, 'privacy-billing-candidate');
  assert.throws(
    () =>
      renderSite({ privacySource: candidate, termsSource, production: true }),
    /explicit owner approval/,
  );
  const approved = candidate
    .replace(
      '<!-- publication-status: owner-review-required -->',
      '<!-- publication-status: owner-approved -->',
    )
    .replace(
      '<!-- effective-date: pending -->',
      '<!-- effective-date: 2026-12-01 -->',
    );
  const privacy = renderSite({
    privacySource: approved,
    termsSource,
    production: true,
  }).get('privacy/index.html');
  assert.deepEqual(
    [...privacy.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((match) => match[1]),
    [
      'Information we collect',
      'Where your journal is kept',
      'Subscriptions and Superwall',
      'How we use information',
      'Who receives it',
      'How long we keep it',
      'Your choices and rights',
      'Keeping your data safe',
      'Age',
      'Changes',
      'Contact',
    ],
  );
  for (const promise of [
    /We use Superwall to show the subscription screen and to record purchases made through Apple\./,
    /Superwall processes this information for us as our service provider\./,
    /your JustGO account identifier, or your anonymous account&#39;s identifier before you sign in\./,
    /JustGO still creates an anonymous account on our servers, so you can buy and restore a subscription\. It holds an account identifier, your sign-in sessions and your subscription, and none of your journal\./,
    /Delete all my data does the same for an anonymous account\./,
    /Superwall receives no journal entries, feelings, reflections, email address or sign-in tokens\./,
    /We don&#39;t use it for ads, we don&#39;t share it with ad networks and we don&#39;t use it to track you across other companies&#39; apps or websites\./,
    /We never receive your payment card or Apple account details\./,
    /When you delete your account, we ask Superwall to delete its information about you\./,
    /Cancel your subscription<\/strong> in your Apple account&#39;s subscription settings\./,
    /Deleting the app, your journal or your account does not cancel it\./,
    /JustGO has no ads and no general product analytics\./,
  ])
    assert.match(privacy, promise);
  // Internal labels, other providers and the tracking setting stay out of the
  // public text, as in the published notice.
  assert.doesNotMatch(
    privacy,
    /superwallOnly|QStash|Supabase|Cloudflare|Sentry|Vercel|Gmail|us-east|Workers|Hyperdrive|\bbeta\b|<!--|DATA_INVENTORY|P16-/,
  );
});

// Paid billing's Terms candidate waits for Anthony's approval in its own file.
// When it replaces the draft, move these checks to the draft test.
test('the billing Terms candidate adds Subscriptions, stays unapproved and publishes only once approved and dated', async () => {
  const [candidate, draft, privacySource] = await Promise.all(
    [
      'TERMS_BILLING_CANDIDATE.md',
      'TERMS_DRAFT.md',
      'PRIVACY_POLICY_DRAFT.md',
    ].map((name) =>
      readFile(new URL(`../../docs/legal/${name}`, import.meta.url), 'utf8'),
    ),
  );
  const document = parseDocument(candidate);
  assert.equal(document.status, 'owner-review-required');
  assert.equal(document.effectiveDate, 'pending');
  assert.equal(document.version, 'terms-billing-candidate');
  assert.throws(
    () =>
      renderSite({ privacySource, termsSource: candidate, production: true }),
    /explicit owner approval/,
  );
  const approved = candidate
    .replace(
      '<!-- publication-status: owner-review-required -->',
      '<!-- publication-status: owner-approved -->',
    )
    .replace(
      '<!-- effective-date: pending -->',
      '<!-- effective-date: 2026-12-01 -->',
    );
  const terms = renderSite({
    privacySource,
    termsSource: approved,
    production: true,
  }).get('terms/index.html');
  assert.deepEqual(
    [...terms.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((match) => match[1]),
    [
      'About JustGO',
      'Using JustGO',
      'The app license',
      'Your account',
      'Subscriptions',
      'Your content',
      'Your data',
      'Availability',
      'Changes and contact',
    ],
  );
  // Every section but Subscriptions keeps the published text.
  const publicText = (source) =>
    source
      .slice(source.indexOf('<!-- public:start -->'))
      .replace(/\n## Subscriptions\n[\s\S]*?(?=\n## )/, '');
  assert.equal(publicText(candidate), publicText(draft));
  for (const promise of [
    /Starting a challenge needs a JustGO subscription\./,
    /JustGO sells auto-renewing subscriptions through Apple’s App Store\./,
    /Unless you cancel at least 24 hours before the trial ends, the subscription continues and Apple charges the plan’s price\./,
    /Your subscription renews automatically for the same length, unless you cancel at least 24 hours before the current period ends\./,
    /You can cancel at any time in your Apple account’s subscription settings\./,
    /Deleting the app, your journal or your JustGO account does not cancel a subscription\./,
    /<a href="https:\/\/reportaproblem\.apple\.com\/">reportaproblem\.apple\.com<\/a>/,
    /We can’t issue refunds ourselves\./,
    /A new price never applies to a period you’ve already paid for\./,
    /Your history, journal and reflections stay, and you can still export or delete them\./,
    /the subscription moves into that JustGO account along with the journal on this phone\./,
    /Restoring a subscription doesn’t bring back a journal that wasn’t signed in, synced with iCloud or exported\./,
  ])
    assert.match(terms, promise);
  // Prices, plan names and providers stay out of the public text, so a paywall
  // test or a price change needs no new Terms.
  assert.doesNotMatch(
    terms,
    /\$|US\$|\d+-day|\bAnnual\b|\bMonthly\b|Superwall|StoreKit|Supabase|Cloudflare|Sentry|\bbeta\b|<!--|P16-/,
  );
});
