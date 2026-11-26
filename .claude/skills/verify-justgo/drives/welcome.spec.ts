import { test, expect } from '../../../../e2e/support/fixtures';
import {
  journeyApiPath,
  journeyApiUrl,
} from '../../../../e2e/support/environment';
import { capture, writeProof } from './evidence';

test('welcome-guest: Welcome and Terms lead a guest to the deck without creating an account', async ({
  page,
  fixtureDatabase,
}) => {
  const users = async () =>
    (
      await fixtureDatabase.query<{ n: number }>(
        'select count(*)::int as n from justgo.users',
      )
    ).rows[0]?.n;
  const before = await users();
  const apiRequests = new Set<string>();
  page.on('request', (request) => {
    const url = new URL(request.url());
    if ((journeyApiPath(request.url()) ?? url.pathname).startsWith('/v1/'))
      apiRequests.add(`${url.origin}${url.pathname}`);
  });

  await page.goto('/welcome');
  for (const name of ['Sign in with Apple', 'Sign in with Google'])
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Continue', exact: true }),
  ).toBeEnabled();
  await capture(page, 'welcome', '01-welcome');

  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Terms & Privacy', exact: true }),
  ).toBeVisible();
  for (const [name, document] of [
    ['Terms of Service', 'terms'],
    ['Privacy Policy', 'privacy'],
  ] as const)
    await expect(page.getByRole('link', { name, exact: true })).toHaveAttribute(
      'href',
      `${journeyApiUrl}/legal/${document}`,
    );
  await capture(page, 'welcome', '02-terms');

  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(
    page.getByRole('button', {
      name: "I'll do it, accept challenge",
      exact: true,
    }),
  ).toBeVisible();
  await capture(page, 'welcome', '03-deck');

  const guest = await page.evaluate(
    () =>
      (
        JSON.parse(
          localStorage.getItem('justgo.identity.managed.v1') ?? '{}',
        ) as { guestId?: string }
      ).guestId,
  );
  await writeProof('welcome', {
    entryPoint: 'Welcome > Continue > Terms & Privacy > Continue',
    usersBefore: before,
    usersAfter: await users(),
    guestCollection: Boolean(guest),
    apiRequests: [...apiRequests].sort(),
  });
  expect(guest).toBeTruthy();
  expect(await users()).toBe(before);
  expect(apiRequests.size).toBeGreaterThan(0);
  expect(
    [...apiRequests].filter((url) => !url.startsWith(`${journeyApiUrl}/v1/`)),
  ).toEqual([]);
});

test('welcome-catalog-failure: a sign-in opens the shipped openers with no spinner or error when challenges fail to load', async ({
  page,
}) => {
  const catalogRequests: number[] = [];
  await page.route(`${journeyApiUrl}/v1/challenges`, (route) => {
    catalogRequests.push(Date.now());
    return route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'UNAVAILABLE', requestId: 'drive-fixture' }),
    });
  });
  await page.goto('/welcome');
  await page
    .getByRole('button', { name: 'Sign in with Google', exact: true })
    .click();
  const accept = page.getByRole('button', {
    name: "I'll do it, accept challenge",
    exact: true,
  });
  await expect(accept).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await expect(page.getByText(/couldn’t load/)).toHaveCount(0);
  await capture(page, 'welcome', '04-catalog-failure-deck');
  await page.unroute(`${journeyApiUrl}/v1/challenges`);
  await writeProof('welcome-catalog-failure', {
    catalogRequests: catalogRequests.length,
  });
  expect(catalogRequests.length).toBeGreaterThan(0);
});

test('welcome-guest-offline: a first-launch guest gets the shipped openers with no spinner or error when challenges fail to load', async ({
  page,
}) => {
  const catalog = (url: URL) =>
    url.href.startsWith(journeyApiUrl) &&
    /\/v1\/(guest\/)?challenges$/.test(url.pathname);
  const catalogRequests: string[] = [];
  await page.route(catalog, (route) => {
    catalogRequests.push(new URL(route.request().url()).pathname);
    return route.abort('internetdisconnected');
  });
  await page.goto('/welcome');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Terms & Privacy', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(
    page.getByRole('button', {
      name: "I'll do it, accept challenge",
      exact: true,
    }),
  ).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await capture(page, 'welcome', '05-guest-offline-deck');
  await page.unroute(catalog);
  await writeProof('welcome-guest-offline', {
    catalogRequests,
  });
  expect(catalogRequests.length).toBeGreaterThan(0);
});
