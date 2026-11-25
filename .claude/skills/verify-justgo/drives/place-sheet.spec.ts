import type { Page } from '@playwright/test';
import { test, expect } from '../../../../e2e/support/fixtures';
import { continueAsGuest } from '../../../../e2e/support/managed-account';
import { placePill } from '../../../../e2e/support/screens';
import { capture, writeProof } from './evidence';

const sheetOf = (page: Page) => page.getByTestId('venue-sheet');
const place = (page: Page, name: string) =>
  sheetOf(page).getByRole('radio', { name, exact: true });

// React Native Web writes no aria-checked for these chips, so a pick is read
// off the selected chip's fill.
const fill = (page: Page, name: string) =>
  place(page, name).evaluate((node) => getComputedStyle(node).backgroundColor);
async function expectPicked(page: Page, name: string, selectedFill: string) {
  await expect.poll(() => fill(page, name)).toBe(selectedFill);
  const others = [
    'Streets',
    'Park',
    'Gym',
    'Cafe',
    'Bookstore',
    'Bars & Clubs',
  ];
  for (const other of others.filter((o) => o !== name))
    expect(await fill(page, other)).not.toBe(selectedFill);
}

/** The sheet's offset from its resting place, read off its transform. */
const sheetOffset = (page: Page) =>
  sheetOf(page).evaluate((node) => {
    const m = getComputedStyle(node).transform.match(/matrix\(([^)]+)\)/);
    return m ? Number(m[1]!.split(',')[5]) : 0;
  });

/** Drags the sheet down by its title with the mouse, then lets go. */
async function dragSheet(page: Page, distance: number) {
  const title = sheetOf(page).getByRole('heading', { name: 'Where are you?' });
  const box = (await title.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  const steps = Math.ceil(distance / 10);
  for (let step = 1; step <= steps; step++) {
    await page.mouse.move(x, y + (distance * step) / steps);
    await page.waitForTimeout(16);
  }
  const during = await sheetOffset(page);
  await page.mouse.up();
  return during;
}

async function openSheet(page: Page, from: string) {
  await placePill(page, from).click();
  await expect(sheetOf(page)).toHaveCount(1);
  // Wait for the slide in to finish.
  await expect.poll(() => sheetOffset(page)).toBe(0);
}

for (const appearance of ['dark', 'light'] as const) {
  test(`place-sheet (${appearance}): a pick saves the place and keeps the sheet open until a drag or scrim tap`, async ({
    page,
  }) => {
    const feature = `place-sheet-${appearance === 'dark' ? 'navy' : 'cream'}`;
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(
      (value) => localStorage.setItem('justgo:appearance:v1', value),
      appearance,
    );
    await continueAsGuest(page);
    const opener = page.getByTestId('opener-text');
    await expect(opener).toHaveCount(1);
    const streetsOpener = await opener.textContent();

    await openSheet(page, 'Streets');
    const selectedFill = await fill(page, 'Streets');
    await expectPicked(page, 'Streets', selectedFill);
    await capture(page, feature, '01-open');

    // A pick checks the new place, and the sheet stays where it is.
    await place(page, 'Gym').click();
    await expectPicked(page, 'Gym', selectedFill);
    await page.waitForTimeout(600);
    await expect(sheetOf(page)).toHaveCount(1);
    expect(await sheetOffset(page)).toBe(0);
    await capture(page, feature, '02-picked-gym-still-open');

    // A second pick in the same visit moves the choice again.
    await place(page, 'Park').click();
    await expectPicked(page, 'Park', selectedFill);
    await expect(sheetOf(page)).toHaveCount(1);

    // A short drag follows the finger and settles back.
    const shortDrag = await dragSheet(page, 40);
    await expect.poll(() => sheetOffset(page)).toBe(0);
    await expect(sheetOf(page)).toHaveCount(1);
    await capture(page, feature, '03-short-drag-settled');

    // A long drag closes it.
    const longDrag = await dragSheet(page, 160);
    await expect(sheetOf(page)).toHaveCount(0);
    await expect(placePill(page, 'Park')).toBeVisible();
    await expect(opener).not.toHaveText(streetsOpener!);
    const parkOpener = await opener.textContent();
    await capture(page, feature, '04-dragged-closed-park');

    // A scrim tap closes it too.
    await openSheet(page, 'Park');
    await page
      .getByTestId('venue-sheet-scrim')
      .click({ position: { x: 20, y: 20 } });
    await expect(sheetOf(page)).toHaveCount(0);
    await capture(page, feature, '05-scrim-closed');

    // The pick was saved: a reload keeps Park.
    await page.reload();
    await expect(placePill(page, 'Park')).toBeVisible();
    await capture(page, feature, '06-reloaded-park');

    await writeProof(feature, {
      appearance,
      streetsOpener,
      parkOpener,
      shortDragOffset: shortDrag,
      longDragOffset: longDrag,
      savedAfterReload: 'Park',
    });
    // The sheet takes the drag after its first 10 px step, then follows it.
    expect(shortDrag).toBeGreaterThanOrEqual(25);
    expect(longDrag).toBeGreaterThanOrEqual(140);
  });
}

test('place-sheet (reduced motion): a pick keeps the sheet open and a drag closes it with no slide', async ({
  page,
}) => {
  const feature = 'place-sheet-reduced';
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await continueAsGuest(page);
  await openSheet(page, 'Streets');
  const selectedFill = await fill(page, 'Streets');
  await place(page, 'Cafe').click();
  await expectPicked(page, 'Cafe', selectedFill);
  await page.waitForTimeout(300);
  await expect(sheetOf(page)).toHaveCount(1);
  // A short drag snaps back on the release, with no frames in between.
  await dragSheet(page, 40);
  expect(await sheetOffset(page)).toBe(0);
  await capture(page, feature, '01-picked-still-open');
  await dragSheet(page, 160);
  await expect(sheetOf(page)).toHaveCount(0);
  await expect(placePill(page, 'Cafe')).toBeVisible();
  await capture(page, feature, '02-dragged-closed');
  await writeProof(feature, { picked: 'Cafe', closedBy: 'drag' });
});

for (const kind of ['scrim', 'drag'] as const) {
  test(`place-sheet (${kind} close): a drag during the slide away leaves it alone and the sheet goes`, async ({
    page,
  }) => {
    const feature = `place-sheet-${kind}-then-drag`;
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await continueAsGuest(page);
    await openSheet(page, 'Streets');
    if (kind === 'scrim')
      await page
        .getByTestId('venue-sheet-scrim')
        .click({ position: { x: 20, y: 20 } });
    else await dragSheet(page, 160);
    // A second drag lands while the sheet is still sliding away.
    const leaving = await sheetOffset(page);
    const title = sheetOf(page).getByRole('heading', {
      name: 'Where are you?',
    });
    const box = await title.boundingBox();
    if (box) {
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      for (let step = 1; step <= 4; step++)
        await page.mouse.move(x, y + (30 * step) / 4);
      await page.mouse.up();
    }
    await expect(sheetOf(page)).toHaveCount(0);
    await expect(placePill(page, 'Streets')).toBeVisible();
    await capture(page, feature, '01-closed');
    // The page is usable again: the pill opens the sheet once more.
    await openSheet(page, 'Streets');
    await capture(page, feature, '02-reopened');
    await writeProof(feature, { leaving, draggedDuringExit: box !== null });
    expect(box).not.toBeNull();
  });
}

// A pill tap once counted as the first half of the stage's double tap, so a
// quick second pill tap after closing the sheet accepted the opener.
for (const close of ['scrim', 'escape'] as const) {
  test(`place-sheet (${close}): a quick second pill tap reopens the sheet and never accepts`, async ({
    page,
  }) => {
    const feature = `place-sheet-pill-retap-${close}`;
    await page.emulateMedia({
      reducedMotion: close === 'escape' ? 'reduce' : 'no-preference',
    });
    await continueAsGuest(page);
    const pill = placePill(page, 'Streets');
    await expect(pill).toBeVisible();
    const first = Date.now();
    await pill.click();
    await expect(sheetOf(page)).toHaveCount(1);
    if (close === 'scrim')
      await page
        .getByTestId('venue-sheet-scrim')
        .click({ position: { x: 20, y: 20 } });
    else await page.keyboard.press('Escape');
    await expect(sheetOf(page)).toHaveCount(0);
    await pill.click();
    const gap = Date.now() - first;
    await expect(sheetOf(page)).toHaveCount(1);
    await capture(page, feature, '01-reopened');
    await expect(page.getByText('Active challenge')).toHaveCount(0);
    await writeProof(feature, { secondTapAfterMs: gap });
    expect(gap).toBeLessThan(500);
  });
}
