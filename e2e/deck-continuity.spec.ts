import {
  challengeCardSchema,
  venueSchema,
  type Venue,
} from '@justgo/contracts';
import type { Page } from '@playwright/test';
import { z } from 'zod';
import { test, expect } from './support/fixtures';
import { continueToReflection, signInFixture } from './support/managed-account';
import { choosePlace, placePill } from './support/screens';

const savedDeckSchema = z.object({
  version: z.literal(1),
  accountId: z.uuid(),
  selected: venueSchema,
  orders: z.partialRecord(venueSchema, z.array(challengeCardSchema.shape.id)),
});

async function createAccount(page: Page) {
  await page.goto('/recovery');
  const signOut = page.getByRole('switch', { checked: true });
  const signIn = page.getByRole('switch', {
    name: 'Apple',
    exact: true,
  });
  // Both states use the same switch; hydration enables it after restoring identity.
  await expect(signIn).toBeEnabled();
  if (await signOut.isVisible()) {
    await signOut.click();
    await page
      .getByRole('alertdialog', { name: 'Log out?', exact: true })
      .getByRole('button', { name: 'Log out', exact: true })
      .click();
    await expect(signIn).toBeEnabled();
  }
  return signInFixture(page, { subjectHandle: null });
}
async function recover(page: Page, subjectHandle: string) {
  await page.goto('/recovery');
  await page.getByRole('switch', { checked: true }).click();
  await page
    .getByRole('alertdialog', { name: 'Log out?', exact: true })
    .getByRole('button', { name: 'Log out', exact: true })
    .click();
  await expect(
    page.getByRole('switch', { name: 'Apple', exact: true }),
  ).toBeEnabled();
  await signInFixture(page, { subjectHandle });
}

async function frontCard(page: Page) {
  const front = page.getByTestId('opener-text');
  await expect(front).toHaveCount(1);
  const nativeId = await front.getAttribute('id');
  expect(nativeId).toMatch(/^opener-/);
  return nativeId!.slice('opener-'.length);
}

const showing = (page: Page, id: string) =>
  expect(page.getByTestId('opener-text')).toHaveAttribute('id', `opener-${id}`);
const notShowing = async (page: Page, id: string) => {
  await expect(page.getByTestId('opener-text')).toHaveCount(1);
  await expect(page.getByTestId('opener-text')).not.toHaveAttribute(
    'id',
    `opener-${id}`,
  );
};

async function savedDeck(page: Page, accountId: string) {
  const raw = await page.evaluate(
    (id) => localStorage.getItem(`justgo:v1:${id}:decks`),
    accountId,
  );
  return raw === null ? null : savedDeckSchema.parse(JSON.parse(raw));
}

async function expectSavedFront(
  page: Page,
  accountId: string,
  venue: Venue,
  id: string,
) {
  await expect
    .poll(async () => {
      const saved = await savedDeck(page, accountId);
      return {
        accountId: saved?.accountId,
        selected: saved?.selected,
        front: saved?.orders[venue]?.[0],
      };
    })
    .toEqual({ accountId, selected: venue, front: id });
}

test('saved venue decks resume their rotated front cards after reload and stay on the phone when another account signs in', async ({
  page,
  fixtureDatabase,
}) => {
  const account = await createAccount(page);
  await expect(placePill(page, 'Streets')).toBeVisible();
  const initialStreets = await frontCard(page);
  await page
    .getByRole('button', { name: 'Swipe up to skip', exact: true })
    .click();
  await notShowing(page, initialStreets);
  const streets = await frontCard(page);
  await expectSavedFront(page, account.userId, 'streets', streets);

  await choosePlace(page, 'Streets', 'Gym');
  const initialGym = await frontCard(page);
  await page
    .getByRole('button', { name: 'Double tap to accept', exact: true })
    .click();
  await page.getByRole('button', { name: 'Give up', exact: true }).click();
  await notShowing(page, initialGym);
  const afterGiveUp = await frontCard(page);
  await page
    .getByRole('button', { name: 'Double tap to accept', exact: true })
    .click();
  await page.getByRole('button', { name: 'Completed', exact: true }).click();
  await continueToReflection(page);
  await expect(
    page.getByRole('button', { name: 'Close reflection', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await notShowing(page, afterGiveUp);
  const gym = await frontCard(page);
  await expectSavedFront(page, account.userId, 'gym', gym);
  const saved = await savedDeck(page, account.userId);
  expect(saved?.orders.streets?.[0]).toBe(streets);

  await recover(page, account.subjectHandle);
  await expect(placePill(page, 'Gym')).toBeVisible();
  await showing(page, gym);
  expect(await savedDeck(page, account.userId)).toEqual(saved);
  await choosePlace(page, 'Gym', 'Streets');
  await showing(page, streets);
  await expectSavedFront(page, account.userId, 'streets', streets);
  await choosePlace(page, 'Streets', 'Gym');
  await expectSavedFront(page, account.userId, 'gym', gym);

  await page.reload();
  // One person owns the phone, so the next account takes its journal and deck.
  const other = await createAccount(page);
  expect(other.userId).not.toBe(account.userId);
  await expect(placePill(page, 'Gym')).toBeVisible();
  await showing(page, gym);
  await expect
    .poll(() => savedDeck(page, other.userId))
    .toEqual({ ...saved, accountId: other.userId });
  expect(await savedDeck(page, account.userId)).toBeNull();

  await recover(page, account.subjectHandle);
  await expect(placePill(page, 'Gym')).toBeVisible();
  await showing(page, gym);
  await expect.poll(() => savedDeck(page, account.userId)).toEqual(saved);
  expect(await savedDeck(page, other.userId)).toBeNull();
  for (const userId of [account.userId, other.userId])
    await expect
      .poll(
        async () =>
          (
            await fixtureDatabase.query(
              'select id from justgo.attempts where user_id=$1',
              [userId],
            )
          ).rows.length,
      )
      .toBe(1);
});
