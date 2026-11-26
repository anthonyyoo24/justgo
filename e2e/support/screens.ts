import type { Page } from '@playwright/test';
import { expect } from './fixtures';

// expo-router marks each unfocused web screen `inert` (58.0.31 and later;
// earlier releases used `aria-hidden`). Browsers hide inert content from
// people and assistive technology, but Playwright's role queries still match
// it, so a link that every tab renders resolves to more than one element.
export const outsideInertScreens = (page: Page) =>
  page.locator(':not([inert]):not([inert] *)');

/** The Open Settings link of the focused screen. */
export const openSettingsLink = (page: Page) =>
  page
    .getByRole('link', { name: 'Open Settings', exact: true })
    .and(outsideInertScreens(page));

/** The Openers page's place pill, which names the saved place. */
export const placePill = (page: Page, place: string) =>
  page.getByRole('button', {
    name: `Place: ${place}. Change place`,
    exact: true,
  });

/**
 * Opens the place sheet from the pill, picks a place and waits for it to close.
 */
export async function choosePlace(page: Page, from: string, to: string) {
  await placePill(page, from).click();
  const sheet = page.getByTestId('venue-sheet');
  await sheet.getByRole('radio', { name: to, exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(placePill(page, to)).toBeVisible();
}
