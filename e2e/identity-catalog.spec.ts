import type { Page } from '@playwright/test';
import { test, expect } from './support/fixtures';
import { journeyApiUrl } from './support/environment';
import {
  completeChallenge,
  continueAsGuest,
  signInFixture,
} from './support/managed-account';
import { localJournalEntries } from './support/journal';
import { managedSessionResponseSchema } from '@justgo/contracts';

async function signOut(page: Page) {
  await page.goto('/recovery');
  await page.getByRole('switch', { checked: true }).click();
  await expect(
    page
      .getByRole('alertdialog', { name: 'Log out?', exact: true })
      .getByText(
        'Your saved data will stay on this phone. Account syncing will stop until you sign in again.',
        { exact: true },
      ),
  ).toBeVisible();
  await page
    .getByRole('alertdialog', { name: 'Log out?', exact: true })
    .getByRole('button', { name: 'Log out', exact: true })
    .click();
  for (const provider of ['Apple', 'Google']) {
    const method = page.getByRole('switch', { name: provider, exact: true });
    await expect(method).not.toBeChecked();
    await expect(method).toBeEnabled();
  }
}

test('logout uses an isolated modal without expanding Account and retains failure/retry until revocation finishes', async ({
  page,
}) => {
  await signInFixture(page);
  await page.goto('/recovery');
  const logout = page.getByRole('switch', { checked: true });
  const deleteAccount = page.getByRole('button', {
    name: 'Delete account',
    exact: true,
    includeHidden: true,
  });
  await expect(logout).toBeEnabled();
  const before = await deleteAccount.boundingBox();
  if (!before) throw new Error('Delete account row must be measurable');
  await logout.click();
  const dialog = page.getByRole('alertdialog', {
    name: 'Log out?',
    exact: true,
  });
  await expect(dialog).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Delete account', exact: true }),
  ).toHaveCount(0);
  await expect(async () => {
    const after = await deleteAccount.boundingBox();
    if (!after)
      throw new Error('Underlying Account layout must remain measurable');
    expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(1);
  }).toPass();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(logout).toBeEnabled();

  let releaseFailure = () => {};
  let releaseSuccess = () => {};
  const failure = new Promise<void>((resolve) => {
    releaseFailure = resolve;
  });
  const success = new Promise<void>((resolve) => {
    releaseSuccess = resolve;
  });
  let requests = 0;
  await page.route(`${journeyApiUrl}/v1/auth/logout`, async (route) => {
    requests++;
    if (requests === 1) {
      await failure;
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'UNAVAILABLE',
          requestId: 'logout-modal-fixture',
        }),
      });
    } else {
      await success;
      await route.continue();
    }
  });
  try {
    await logout.click();
    const confirm = dialog.getByRole('button', {
      name: 'Log out',
      exact: true,
    });
    await confirm.click();
    await expect(confirm).toBeDisabled();
    await expect(confirm).toHaveAttribute('aria-busy', 'true');
    await expect(
      dialog.getByRole('progressbar', { name: 'Logging out', exact: true }),
    ).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: 'Cancel', exact: true }),
    ).toBeDisabled();
    releaseFailure();
    await expect(dialog.getByRole('alert')).toBeVisible();
    await expect(confirm).toBeEnabled();
    await confirm.click();
    await expect(confirm).toBeDisabled();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    releaseSuccess();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByRole('switch', { name: 'Apple', exact: true }),
    ).toBeEnabled();
    await expect(
      page.getByRole('switch', { name: 'Apple', exact: true }),
    ).not.toBeChecked();
    expect(requests).toBe(2);
  } finally {
    releaseFailure();
    releaseSuccess();
    await page.unrouteAll({ behavior: 'wait' });
  }
});

test('provider sign-in failures reset between visits and leave no Account connection footer', async ({
  page,
}) => {
  await continueAsGuest(page);
  await page.goto('/recovery');
  await page.route(`${journeyApiUrl}/__fixtures/provider-sessions`, (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        code: 'UNAVAILABLE',
        requestId: 'fixture-sign-in-failure',
      }),
    }),
  );
  for (const provider of ['Google', 'Apple', 'Apple', 'Google']) {
    await page.getByRole('switch', { name: provider, exact: true }).click();
    await expect(page).toHaveURL(
      new RegExp(`/account/sign-in\\?provider=${provider.toLowerCase()}$`),
    );
    await expect(
      page.getByRole('heading', {
        name: 'Keep your data with your account',
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page
      .getByRole('button', { name: `Sign in with ${provider}`, exact: true })
      .click();
    await expect(page.getByRole('alert')).toHaveText(
      'Couldn’t finish connecting. Please try again. Your saved data was kept.',
    );
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page).toHaveURL(/\/recovery$/);
    await expect(
      page.getByRole('switch', { name: provider, exact: true }),
    ).not.toBeChecked();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Retry connection', exact: true }),
    ).toHaveCount(0);
  }
});

test('provider login, logout and a different account’s login keep one phone journal and bring it into each account (#492)', async ({
  page,
  fixtureDatabase,
}) => {
  const first = await signInFixture(page, { provider: 'apple' });
  await completeChallenge(page, 'Disposable first account writing');
  await expect
    .poll(
      async () =>
        (
          await fixtureDatabase.query(
            'select count(*)::int as n from justgo.attempts where user_id=$1',
            [first.userId],
          )
        ).rows[0].n,
    )
    .toBe(1);
  await expect
    .poll(
      async () =>
        (
          await fixtureDatabase.query(
            'select count(*)::int as n from justgo.journal_versions where user_id=$1',
            [first.userId],
          )
        ).rows[0].n,
    )
    .toBe(1);
  await page.reload();
  await expect(
    page.getByRole('button', {
      name: "I'll do it, accept challenge",
      exact: true,
    }),
  ).toBeVisible();
  const oldEntries = await localJournalEntries(page, first.userId);
  expect(oldEntries).toHaveLength(1);
  await signOut(page);
  const revoked = await page.request.get(`${journeyApiUrl}/v1/auth/session`, {
    headers: { authorization: `Bearer ${first.token}` },
  });
  expect(revoked.status()).toBe(401);
  expect(await localJournalEntries(page, first.userId)).toEqual(oldEntries);
  await page.goto('/progress');
  await expect(page.getByText('Total reps', { exact: true })).toBeVisible();
  const signedOut = await page.evaluate(
    () =>
      JSON.parse(
        localStorage.getItem('justgo.identity.managed.v1') ?? '{}',
      ) as { collection: { id: string }; account: unknown },
  );
  expect(signedOut).toMatchObject({
    collection: { id: first.userId },
    account: null,
  });

  const second = await signInFixture(page, {
    provider: 'google',
    subjectHandle: null,
  });
  expect(second.userId).not.toBe(first.userId);
  await page.goto('/progress');
  await expect(page.getByText('Total reps', { exact: true })).toBeVisible();
  // One person uses the phone, so its journal joins the account that signed in.
  const sameJournal = (entries: typeof oldEntries) =>
    entries.map(({ id, reflection }) => ({ id, text: reflection.text }));
  await expect
    .poll(async () =>
      sameJournal(await localJournalEntries(page, second.userId)),
    )
    .toEqual(sameJournal(oldEntries));
  await expect
    .poll(async () => await localJournalEntries(page, first.userId))
    .toEqual([]);
  for (const table of ['attempts', 'journal_versions'])
    await expect
      .poll(
        async () =>
          (
            await fixtureDatabase.query(
              `select count(*)::int as n from justgo.${table} where user_id=$1`,
              [second.userId],
            )
          ).rows[0].n,
      )
      .toBe(1);
  await signOut(page);
  const returned = await signInFixture(page, {
    provider: 'apple',
    subjectHandle: first.subjectHandle,
  });
  expect(returned.userId).toBe(first.userId);
  expect(returned.sessionId).not.toBe(first.sessionId);
  await expect
    .poll(async () =>
      sameJournal(await localJournalEntries(page, first.userId)),
    )
    .toEqual(sameJournal(oldEntries));
  await expect
    .poll(async () => await localJournalEntries(page, second.userId))
    .toEqual([]);
  // The entry the first account already held stays single on the server.
  expect(
    (
      await fixtureDatabase.query(
        'select count(*)::int as n from justgo.attempts where user_id=$1',
        [first.userId],
      )
    ).rows[0].n,
  ).toBe(1);
  await expect(
    page.getByRole('heading', { name: 'Terms & Privacy', exact: true }),
  ).toHaveCount(0);
  expect(
    (
      await fixtureDatabase.query(
        'select count(*)::int as n from justgo.managed_auth_accounts where user_id=any($1::uuid[])',
        [[first.userId, second.userId]],
      )
    ).rows[0].n,
  ).toBe(2);
});

test('a remotely revoked provider session blocks cloud writes while keeping its owner’s phone history readable', async ({
  page,
  fixtureDatabase,
}) => {
  const account = await signInFixture(page);
  await completeChallenge(page, 'Disposable revoked account writing');
  const entries = await localJournalEntries(page, account.userId);
  await fixtureDatabase.query(
    'update justgo.managed_auth_sessions set revoked_at=now() where id=$1 and user_id=$2',
    [account.sessionId, account.userId],
  );
  await page.reload();
  await page.goto('/recovery');
  await expect(
    page.getByRole('switch', { name: 'Apple', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Log out', exact: true }),
  ).toHaveCount(0);
  await page.goto('/progress');
  await expect(page.getByText('Total reps', { exact: true })).toBeVisible();
  expect(await localJournalEntries(page, account.userId)).toEqual(entries);
  const returned = await signInFixture(page, {
    subjectHandle: account.subjectHandle,
  });
  expect(returned.userId).toBe(account.userId);
  expect(returned.sessionId).not.toBe(account.sessionId);
});

test('guest writing remains the same journal through automatic sign-in, logout and returning sign-in', async ({
  page,
  fixtureDatabase,
}) => {
  const guestId = await continueAsGuest(page);
  await completeChallenge(page, 'Disposable continuity writing');
  const guestEntries = await localJournalEntries(page, guestId);
  expect(guestEntries).toHaveLength(1);
  const account = await signInFixture(page);
  const merged = await localJournalEntries(page, account.userId);
  expect(merged).toHaveLength(1);
  expect(merged[0]?.id).toBe(guestEntries[0]?.id);
  expect(merged[0]?.accountId).toBe(account.userId);
  expect(await localJournalEntries(page, guestId)).toEqual([]);
  await signOut(page);
  await expect(
    page.getByRole('button', { name: 'View guest data', exact: true }),
  ).toHaveCount(0);
  expect(await localJournalEntries(page, account.userId)).toEqual(merged);
  await page.reload();
  await page.goto('/progress');
  await expect(page.getByText('Total reps', { exact: true })).toBeVisible();
  const returned = await signInFixture(page, {
    subjectHandle: account.subjectHandle,
  });
  expect(returned.userId).toBe(account.userId);
  expect(await localJournalEntries(page, account.userId)).toEqual(merged);
  await expect
    .poll(
      async () =>
        (
          await fixtureDatabase.query(
            'select count(*)::int as n from justgo.attempts where user_id=$1',
            [account.userId],
          )
        ).rows[0].n,
    )
    .toBe(1);
});

test('login switches show one active provider, link the other through sign-in to the same account and keep logout cancellable', async ({
  page,
  fixtureDatabase,
}) => {
  const account = await signInFixture(page, { provider: 'apple' });
  await page.goto('/recovery');
  const apple = page.getByRole('switch', { name: 'Apple', exact: true });
  const google = page.getByRole('switch', { name: 'Google', exact: true });
  await expect(apple).toBeChecked();
  await expect(google).not.toBeChecked();
  await expect(
    page.getByText('You’re signed in with Apple.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Log out', exact: true }),
  ).toHaveCount(0);
  await google.click();
  await expect(page).toHaveURL(/account\/sign-in/);
  const link = page.waitForResponse(
    (r) =>
      r.url() === `${journeyApiUrl}/__fixtures/provider-links` &&
      r.request().method() === 'POST',
  );
  const exchange = page.waitForResponse(
    (r) =>
      r.url() === `${journeyApiUrl}/v1/auth/session` &&
      r.request().method() === 'POST',
  );
  await page
    .getByRole('button', { name: 'Sign in with Google', exact: true })
    .click();
  expect((await link).ok()).toBe(true);
  const linked = managedSessionResponseSchema.parse(
    await (await exchange).json(),
  );
  // Google now signs in to the same JustGO account through a new session.
  expect(linked.userId).toBe(account.userId);
  expect(linked.sessionId).not.toBe(account.sessionId);
  await expect(
    page.getByRole('button', {
      name: "I'll do it, accept challenge",
      exact: true,
    }),
  ).toBeVisible();
  await page.goto('/recovery');
  await expect(google).toBeChecked();
  await expect(apple).not.toBeChecked();
  await expect(
    page.getByText('You’re signed in with Google.', { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(google).toBeChecked();
  await expect(apple).not.toBeChecked();
  expect(
    (
      await fixtureDatabase.query(
        'select revoked_at is not null as revoked from justgo.managed_auth_sessions where id=$1',
        [account.sessionId],
      )
    ).rows[0].revoked,
  ).toBe(true);
  await google.click();
  const dialog = page.getByRole('alertdialog', {
    name: 'Log out?',
    exact: true,
  });
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(google).toBeChecked();
  await expect(apple).not.toBeChecked();
  await signOut(page);
});

test('a provider that already has its own account cannot be linked, and the active switch stays on', async ({
  page,
  fixtureDatabase,
}) => {
  const google = await signInFixture(page, { provider: 'google' });
  await signOut(page);
  const apple = await signInFixture(page, {
    provider: 'apple',
    subjectHandle: null,
  });
  expect(apple.userId).not.toBe(google.userId);
  await page.goto('/recovery');
  const appleSwitch = page.getByRole('switch', { name: 'Apple', exact: true });
  const googleSwitch = page.getByRole('switch', {
    name: 'Google',
    exact: true,
  });
  // The fixture loads with the identity runtime, which the switches wait for.
  await expect(appleSwitch).toBeChecked();
  await page.evaluate((handle) => {
    if (!globalThis.justgoProviderFixture)
      throw new Error('Provider fixture not loaded');
    globalThis.justgoProviderFixture.selectLinkIdentity(handle);
  }, google.subjectHandle);
  await googleSwitch.click();
  await expect(page).toHaveURL(/account\/sign-in/);
  const exchanges: string[] = [];
  page.on('request', (request) => {
    if (
      request.url() === `${journeyApiUrl}/v1/auth/session` ||
      request.url() === `${journeyApiUrl}/v1/auth/logout` ||
      request.url() === `${journeyApiUrl}/__fixtures/provider-sessions`
    )
      exchanges.push(`${request.method()} ${request.url()}`);
  });
  const refused = page.waitForResponse(
    (r) => r.url() === `${journeyApiUrl}/__fixtures/provider-links`,
  );
  await page
    .getByRole('button', { name: 'Sign in with Google', exact: true })
    .click();
  expect((await refused).status()).toBe(409);
  const conflict =
    'That Google account already has its own JustGO account, so it can’t be added to this one.';
  await expect(page.getByRole('alert')).toHaveText(conflict);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL(/\/recovery$/);
  await expect(appleSwitch).toBeChecked();
  await expect(googleSwitch).not.toBeChecked();
  await expect(
    page.getByText('You’re signed in with Apple.', { exact: true }),
  ).toBeVisible();
  // Nothing was revoked or registered, and both accounts stay separate.
  expect(exchanges.filter((entry) => !entry.startsWith('GET '))).toEqual([]);
  expect(
    (
      await fixtureDatabase.query(
        'select revoked_at is null as live from justgo.managed_auth_sessions where id=$1',
        [apple.sessionId],
      )
    ).rows[0].live,
  ).toBe(true);
  await page.reload();
  await expect(appleSwitch).toBeChecked();
  await expect(googleSwitch).not.toBeChecked();
});

for (const width of [320, 390]) {
  for (const provider of ['apple', 'google'] as const) {
    test(`active ${provider} subtitle preserves original Account row geometry at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 });
      await continueAsGuest(page);
      await page.goto('/recovery');
      const measure = async (name: 'Apple' | 'Google') => {
        const row = page.getByRole('switch', { name, exact: true });
        await expect(row).toBeEnabled();
        const label = row.getByText(name, { exact: true });
        const [bounds, logo, track, text, font] = await Promise.all([
          row.boundingBox(),
          row.locator('svg').boundingBox(),
          row.getByTestId('settings-toggle-fill').boundingBox(),
          label.boundingBox(),
          label.evaluate((node) => {
            const style = getComputedStyle(node);
            return {
              size: style.fontSize,
              lineHeight: style.lineHeight,
              family: style.fontFamily,
            };
          }),
        ]);
        if (!bounds || !logo || !track || !text)
          throw new Error(
            'Login method and original controls must be measurable',
          );
        return { bounds, logo, track, text, font };
      };
      const before = {
        Apple: await measure('Apple'),
        Google: await measure('Google'),
      };
      for (const name of ['Apple', 'Google'] as const) {
        const method = before[name];
        // Board U1 pads each row 11pt around a 15pt title and a 12.5pt
        // subtitle, and draws the Apple mark 18 x 21 and the Google mark 15 x 15.
        expect(Math.abs(method.bounds.height - 61)).toBeLessThanOrEqual(1);
        expect(
          Math.abs(method.logo.width - (name === 'Apple' ? 18 : 15)),
        ).toBeLessThanOrEqual(0.5);
        expect(method.logo.height).toBe(name === 'Apple' ? 21 : 15);
        expect(method.track.width).toBe(51);
        expect(method.track.height).toBe(31);
      }
      await signInFixture(page, { provider });
      await page.goto('/recovery');
      const active = provider === 'apple' ? 'Apple' : 'Google';
      await expect(
        page.getByRole('switch', { name: active, exact: true }),
      ).toBeChecked();
      const subtitle = page.getByText(`You’re signed in with ${active}.`, {
        exact: true,
      });
      await expect(subtitle).toBeVisible();
      await expect(async () => {
        const order = ['Apple', 'Google'] as const;
        const after = {
          Apple: await measure('Apple'),
          Google: await measure('Google'),
        };
        // Board U1 gives every row a one-line subtitle at 390, so signing in
        // moves nothing. At 320 the longer signed-in subtitle may wrap to one
        // more 12.5pt line, which grows only its own row and moves the rows
        // below it by the same amount.
        const grow = after[active].bounds.height - before[active].bounds.height;
        expect(grow).toBeGreaterThanOrEqual(-1);
        expect(grow).toBeLessThanOrEqual(width === 390 ? 1 : 18);
        for (const [index, name] of order.entries()) {
          const own = name === active;
          const below = index > order.indexOf(active) ? grow : 0;
          // The text block sets the row height, so the label keeps its top
          // and the centered logo and switch move down half the growth.
          const shift = {
            bounds: { x: 0, y: below, width: 0, height: own ? grow : 0 },
            logo: {
              x: 0,
              y: below + (own ? grow / 2 : 0),
              width: 0,
              height: 0,
            },
            track: {
              x: 0,
              y: below + (own ? grow / 2 : 0),
              width: 0,
              height: 0,
            },
          };
          for (const piece of ['bounds', 'logo', 'track'] as const) {
            for (const dimension of ['x', 'y', 'width', 'height'] as const) {
              expect(
                Math.abs(
                  after[name][piece][dimension] -
                    before[name][piece][dimension] -
                    shift[piece][dimension],
                ),
              ).toBeLessThanOrEqual(1);
            }
          }
          expect(after[name].font).toEqual(before[name].font);
          expect(after[name].text.width).toBe(before[name].text.width);
          expect(after[name].text.height).toBe(before[name].text.height);
          expect(
            Math.abs(after[name].text.x - before[name].text.x),
          ).toBeLessThanOrEqual(1);
          expect(
            Math.abs(after[name].text.y - before[name].text.y - below),
          ).toBeLessThanOrEqual(1);
        }
        const [description, label] = await Promise.all([
          subtitle.boundingBox(),
          page
            .getByRole('switch', { name: active, exact: true })
            .getByText(active, { exact: true })
            .boundingBox(),
        ]);
        if (!description || !label)
          throw new Error('Signed-in label and subtitle must be measurable');
        expect(description.y).toBeGreaterThanOrEqual(label.y + label.height);
        expect(description.y + description.height).toBeLessThanOrEqual(
          after[active].bounds.y + after[active].bounds.height,
        );
      }).toPass();
    });
  }
}

test('retired key, code and transfer URLs return to the managed Account page', async ({
  page,
}) => {
  await continueAsGuest(page);
  for (const path of [
    '/account/recover',
    '/account/keys',
    '/account/devices',
    '/account/transfer',
    '/account/troubleshooting',
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/recovery$/);
    await expect(
      page.getByRole('heading', { name: 'Account', exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel('Recovery key', { exact: true })).toHaveCount(
      0,
    );
    await expect(page.getByLabel('Transfer code', { exact: true })).toHaveCount(
      0,
    );
    await expect(page.getByText('Recovery keys', { exact: true })).toHaveCount(
      0,
    );
  }
});
