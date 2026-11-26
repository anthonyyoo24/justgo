import { test, expect } from './support/fixtures';
import { signInFixture } from './support/managed-account';
import { openSettingsLink } from './support/screens';
import type { Page } from '@playwright/test';

/**
 * Get help opens the email app, and the card then hides. Headless Chromium
 * opens no window for a mailto link, so only the press is driven.
 */
async function dismissWithHelp(page: Page) {
  await page
    .getByTestId('saving-notice-overlay')
    .getByRole('button', { name: 'Get help', exact: true })
    .click();
}

for (const width of [320, 390]) {
  test(`unreadable saved data never shifts the app and stays discoverable after Get help at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await signInFixture(page);
    const surface = page.getByTestId('openers-screen');
    const accept = page.getByRole('button', {
      name: 'Double tap to accept',
      exact: true,
    });
    await expect(accept).toBeEnabled();
    const baseline = await surface.boundingBox();
    if (!baseline) throw new Error('Openers screen must be measurable');
    // The existing guarded storage fixture fails reads without changing saved bytes.
    await page.goto('/?storageRead=unreadable');
    const notice = page.getByTestId('saving-notice-overlay');
    await expect(notice).toBeVisible();
    await expect(notice).toHaveCSS('position', 'absolute');
    const unchanged = async () => {
      await expect(accept).toBeEnabled();
      await expect
        .poll(async () => {
          const current = await surface.boundingBox();
          if (!current) return Infinity;
          return Math.max(
            ...(['x', 'y', 'width', 'height'] as const).map((key) =>
              Math.abs(current[key] - baseline[key]),
            ),
          );
        })
        .toBeLessThanOrEqual(1);
    };
    await unchanged();
    await expect(notice.getByRole('alert')).toHaveText(
      'Your entries didn’t load. Close and reopen JustGO.',
    );
    await expect(
      notice.getByRole('button', { name: 'Close', exact: true }),
    ).toHaveCount(1);
    // On Openers the card sits right above the tab bar and never covers it.
    const card = await notice.boundingBox();
    const bar = await page.getByTestId('floating-tab-bar-pill').boundingBox();
    if (!card || !bar) throw new Error('Card and tab bar must be measurable');
    expect(card.y + card.height).toBeLessThanOrEqual(bar.y);
    expect(bar.y - (card.y + card.height)).toBeLessThanOrEqual(20);
    await dismissWithHelp(page);
    await expect(notice).toBeHidden();
    await unchanged();
    await page.getByRole('tab', { name: 'Progress', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Progress', exact: true }),
    ).toBeVisible();
    // Progress keeps the same Settings gear as Openers, so Settings opens
    // from here.
    await expect(openSettingsLink(page)).toHaveCount(1);
    await openSettingsLink(page).click();
    await page.getByRole('link', { name: 'Data', exact: true }).click();
    await expect(page.getByTestId('saving-recovery-panel')).toBeVisible();
    await expect(page.getByTestId('saving-notice-overlay')).toBeHidden();
  });
}

test('a hidden storage card stays hidden when the active challenge opens over the deck', async ({
  page,
}) => {
  await signInFixture(page);
  await page.goto('/?storageRead=unreadable');
  const notices = page.getByTestId('saving-notice-overlay');
  await expect(notices).toHaveCount(1);
  await dismissWithHelp(page);
  await expect(notices).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Double tap to accept', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Completed', exact: true }),
  ).toBeVisible();
  await expect(notices).toHaveCount(0);
});
