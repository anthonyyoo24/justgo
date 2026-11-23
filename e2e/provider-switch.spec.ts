import type { Page } from '@playwright/test';
import type { Pool } from 'pg';
import { test, expect } from './support/fixtures';
import { journeyApiUrl } from './support/environment';
import { signInFixture } from './support/managed-account';

const reconnect =
  'Couldn’t reach JustGO. Your account will reconnect when you’re online. Your saved data was kept.';
const signInAgain = 'Please sign in again. Your saved data was kept.';
const notCompleted = 'Sign-in was not completed. Your saved data was kept.';
const proofKey = 'justgo.auth.provider-switch-proof.v1';

/**
 * Sign in with Apple, then start a switch to Google whose provider redirect
 * leaves the page with `query`, as a web provider sheet does. The app restarts
 * at `/auth/callback` from the storage it wrote before the redirect.
 */
async function switchAndLeave(page: Page, query: string) {
  const account = await signInFixture(page, { provider: 'apple' });
  await page.goto('/recovery');
  await expect(
    page.getByRole('switch', { name: 'Apple', exact: true }),
  ).toBeChecked();
  await page.getByRole('switch', { name: 'Google', exact: true }).click();
  await expect(page).toHaveURL(/\/account\/sign-in/);
  await page.evaluate((value) => {
    if (!globalThis.justgoProviderFixture)
      throw new Error('Provider fixture not loaded');
    globalThis.justgoProviderFixture.redirectNextSignIn(value);
  }, query);
  const providerRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith(`${journeyApiUrl}/__fixtures/provider-`))
      providerRequests.push(new URL(request.url()).pathname);
  });
  const left = page.waitForURL(/\/auth\/callback/);
  await page
    .getByRole('button', { name: 'Sign in with Google', exact: true })
    .click();
  await left;
  return { account, providerRequests };
}

async function sessionRevoked(database: Pool, sessionId: string) {
  const { rows } = await database.query<{ revoked: boolean }>(
    'select revoked_at is not null as revoked from justgo.managed_auth_sessions where id=$1',
    [sessionId],
  );
  return rows[0]?.revoked;
}

// #382 item 4: a provider cancel comes back through the callback URL.
test('a cancelled provider switch returns quietly to Account on the source account', async ({
  page,
  fixtureDatabase,
}) => {
  const { account, providerRequests } = await switchAndLeave(
    page,
    'error=access_denied&error_description=The+user+denied',
  );
  await expect(page).toHaveURL(/\/recovery$/);
  await expect(
    page.getByRole('switch', { name: 'Apple', exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole('switch', { name: 'Google', exact: true }),
  ).not.toBeChecked();
  await expect(page.getByText(notCompleted, { exact: true })).toHaveCount(0);
  await expect(page.getByRole('alert').filter({ visible: true })).toHaveCount(
    0,
  );
  expect(providerRequests).toEqual([]);
  expect(await sessionRevoked(fixtureDatabase, account.sessionId)).toBe(false);
  expect(
    await page.evaluate((key) => sessionStorage.getItem(key), proofKey),
  ).toBeNull();
});

// #413: a switch interrupted mid-sheet restarts while the source check fails.
for (const fault of ['NETWORK', 'UNAVAILABLE', 'UNAUTHORIZED'] as const) {
  test(`a switch restart with ${fault} on the source check keeps the switch proof and says what happened`, async ({
    page,
    context,
    fixtureDatabase,
  }) => {
    await page.route(`${journeyApiUrl}/v1/auth/session`, async (route) => {
      // Fault only the restarted page's source checks, not the first sign-in.
      if (
        route.request().method() !== 'GET' ||
        !/\/auth\/callback/.test(page.url())
      )
        return route.fallback();
      if (fault === 'NETWORK') return route.abort('internetdisconnected');
      if (fault === 'UNAVAILABLE')
        return route.fulfill({
          status: 503,
          contentType: 'text/html',
          body: '<html>proxy</html>',
        });
      return route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'UNAUTHORIZED', requestId: 'synthetic' }),
      });
    });
    const { account } = await switchAndLeave(page, '');
    const expected = fault === 'UNAUTHORIZED' ? signInAgain : reconnect;
    const other = fault === 'UNAUTHORIZED' ? reconnect : signInAgain;
    await expect(
      page.getByText(expected, { exact: true }).filter({ visible: true }),
    ).toBeVisible();
    await expect(page.getByText(other, { exact: true })).toHaveCount(0);
    expect(
      await page.evaluate((key) => sessionStorage.getItem(key), proofKey),
    ).not.toBeNull();
    if (fault === 'UNAUTHORIZED') return;
    // Back online, the background retry restores the source account.
    await page.unroute(`${journeyApiUrl}/v1/auth/session`);
    const recheck = page.waitForResponse(
      (response) =>
        response.url() === `${journeyApiUrl}/v1/auth/session` &&
        response.request().method() === 'GET',
    );
    await context.setOffline(true);
    await context.setOffline(false);
    expect((await recheck).status()).toBe(200);
    await expect(page.getByText(expected, { exact: true })).toHaveCount(0);
    await page.goto('/recovery');
    await expect(
      page.getByRole('switch', { name: 'Apple', exact: true }),
    ).toBeChecked();
    await expect(
      page.getByRole('switch', { name: 'Google', exact: true }),
    ).not.toBeChecked();
    expect(await sessionRevoked(fixtureDatabase, account.sessionId)).toBe(
      false,
    );
  });
}
