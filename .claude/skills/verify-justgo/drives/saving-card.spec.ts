import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../../../../e2e/support/fixtures';
import { signInFixture } from '../../../../e2e/support/managed-account';
import { capture, writeProof } from './evidence';

// Board B3 bottom: the saving card floats right above the tab bar, or above
// a screen's own bottom buttons, never over them.
const feature = 'saving-card';
const accept = (page: Page) =>
  page.getByRole('button', {
    name: 'Double tap to accept',
    exact: true,
  });

async function gapAbove(card: Locator, control: Locator) {
  const a = await card.boundingBox();
  const b = await control.boundingBox();
  if (!a || !b) throw new Error('Card and control must be measurable');
  return Math.round(b.y - (a.y + a.height));
}

for (const colorScheme of ['light', 'dark'] as const)
  test(`saving-card: the card sits above each screen's bottom controls (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 390, height: 844 });
    await signInFixture(page);
    await expect(accept(page)).toBeEnabled();
    // The guarded storage fixture fails reads without changing saved bytes.
    await page.goto('/?storageRead=unreadable');
    // A full-screen cover mounts its own copy above the root one.
    const card = page.getByTestId('saving-notice-overlay').last();
    await expect(card.getByRole('alert')).toHaveText(
      'Your entries didn’t load. Close and reopen JustGO.',
    );
    await expect(
      card.getByRole('button', { name: 'Get help', exact: true }),
    ).toBeVisible();
    const gaps: Record<string, number> = {};
    // On Openers the card sits right above the tab bar.
    gaps.openers = await gapAbove(
      card,
      page.getByTestId('floating-tab-bar-pill'),
    );
    await capture(page, feature, `${colorScheme}-01-openers`);

    await accept(page).click();
    const completed = page.getByRole('button', {
      name: 'Completed',
      exact: true,
    });
    await expect(completed).toBeVisible();
    await expect(card).toBeVisible();
    gaps.active = await gapAbove(card, page.getByTestId('active-outcomes'));
    await capture(page, feature, `${colorScheme}-02-active`);

    // An unreadable journal refuses the completion, so Success and
    // Reflection are covered by component tests of the same anchor.
    for (const gap of Object.values(gaps)) {
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThanOrEqual(40);
    }
    await writeProof(`${feature}-${colorScheme}`, { gaps });
  });
