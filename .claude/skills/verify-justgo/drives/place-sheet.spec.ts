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
    'Campus',
    'Transit',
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
  // A rest before the finger lifts keeps it a slow drag, which a fast swipe
  // would otherwise close.
  await page.waitForTimeout(150);
  await page.mouse.up();
  return during;
}

async function openSheet(page: Page, from: string) {
  await placePill(page, from).click();
  await expect(sheetOf(page)).toHaveCount(1);
  // Wait for the slide in to finish.
  await expect.poll(() => sheetOffset(page)).toBe(0);
}

/**
 * Picks a place and reads the sheet's offset until it is gone, for at most
 * two seconds, so the drive sees whether it slid away or went at once.
 */
async function pickAndWatchClose(page: Page, name: string) {
  await place(page, name).click();
  const offsets: number[] = [];
  const deadline = Date.now() + 2000;
  // Read the DOM directly: a locator would wait for a sheet that has gone.
  while (Date.now() < deadline) {
    const offset = await page.evaluate(() => {
      const node = document.querySelector('[data-testid="venue-sheet"]');
      if (!node) return null;
      const m = getComputedStyle(node).transform.match(/matrix\(([^)]+)\)/);
      return m ? Number(m[1]!.split(',')[5]) : 0;
    });
    if (offset === null) break;
    offsets.push(offset);
  }
  await expect(sheetOf(page)).toHaveCount(0);
  return offsets;
}

// Anthony: a tap on a place saves it and closes the sheet at once.
for (const appearance of ['dark', 'light'] as const) {
  test(`place-sheet (${appearance}): a pick saves the place and slides the sheet away`, async ({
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

    // One tap saves Gym and the sheet slides down out of view.
    const slide = await pickAndWatchClose(page, 'Gym');
    await expect(placePill(page, 'Gym')).toBeVisible();
    await expect(opener).not.toHaveText(streetsOpener!);
    const gymOpener = await opener.textContent();
    await capture(page, feature, '02-picked-gym-closed');

    // The sheet reopens on the saved place.
    await openSheet(page, 'Gym');
    await expectPicked(page, 'Gym', selectedFill);
    await capture(page, feature, '03-reopened-on-gym');

    // A short drag follows the finger and settles back, and a long one closes.
    const shortDrag = await dragSheet(page, 40);
    await expect.poll(() => sheetOffset(page)).toBe(0);
    await expect(sheetOf(page)).toHaveCount(1);
    const longDrag = await dragSheet(page, 160);
    await expect(sheetOf(page)).toHaveCount(0);
    await expect(placePill(page, 'Gym')).toBeVisible();

    // A scrim tap closes it without a pick.
    await openSheet(page, 'Gym');
    await page
      .getByTestId('venue-sheet-scrim')
      .click({ position: { x: 20, y: 20 } });
    await expect(sheetOf(page)).toHaveCount(0);

    // The pick was saved: a reload keeps Gym.
    await page.reload();
    await expect(placePill(page, 'Gym')).toBeVisible();
    await capture(page, feature, '04-reloaded-gym');

    await writeProof(feature, {
      appearance,
      streetsOpener,
      gymOpener,
      closeOffsets: slide,
      shortDragOffset: shortDrag,
      longDragOffset: longDrag,
      savedAfterReload: 'Gym',
    });
    // The close animates: the drive caught the sheet partway down.
    expect(slide.some((offset) => offset > 0)).toBe(true);
    // The sheet takes the drag after its first 10 px step, then follows it.
    expect(shortDrag).toBeGreaterThanOrEqual(25);
    expect(longDrag).toBeGreaterThanOrEqual(140);
  });
}

test('place-sheet (reduced motion): a pick saves the place and closes the sheet with no slide', async ({
  page,
}) => {
  const feature = 'place-sheet-reduced';
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await continueAsGuest(page);
  await openSheet(page, 'Streets');
  const slide = await pickAndWatchClose(page, 'Cafe');
  await expect(placePill(page, 'Cafe')).toBeVisible();
  await capture(page, feature, '01-picked-closed');
  // A short drag snaps back on the release, with no frames in between.
  await openSheet(page, 'Cafe');
  await dragSheet(page, 40);
  expect(await sheetOffset(page)).toBe(0);
  await dragSheet(page, 160);
  await expect(sheetOf(page)).toHaveCount(0);
  await capture(page, feature, '02-dragged-closed');
  await writeProof(feature, { picked: 'Cafe', closeOffsets: slide });
  // No frame caught the sheet partway down.
  expect(slide.every((offset) => offset === 0)).toBe(true);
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

// Transit is the eighth place, last in the sheet, with its own train icon and
// its own 16 cards.
test('place-sheet (transit): Transit shows its icon, saves as the place and deals a Transit card', async ({
  page,
  fixtureDatabase,
}) => {
  const feature = 'place-sheet-transit';
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await continueAsGuest(page);
  const transitTexts = (
    await fixtureDatabase.query<{ text: string }>(
      `select c.text from justgo.venue_cards vc
         join justgo.challenges c on c.id = vc.challenge_id
        where vc.venue_id = 'transit' order by vc.position`,
    )
  ).rows.map(({ text }) => text);
  expect(transitTexts).toHaveLength(16);

  await openSheet(page, 'Streets');
  const radios = sheetOf(page).getByRole('radio');
  await expect(radios).toHaveCount(8);
  await expect(radios.last()).toHaveAccessibleName('Transit');
  await expect(place(page, 'Transit').locator('svg')).toHaveCount(1);
  await capture(page, feature, '01-open');

  await pickAndWatchClose(page, 'Transit');
  await expect(placePill(page, 'Transit')).toBeVisible();
  const opener = page.getByTestId('opener-text');
  await expect
    .poll(async () => transitTexts.includes((await opener.textContent()) ?? ''))
    .toBe(true);
  const transitOpener = await opener.textContent();
  await capture(page, feature, '02-picked-transit');

  // The pick was saved: a reload keeps Transit.
  await page.reload();
  await expect(placePill(page, 'Transit')).toBeVisible();
  await writeProof(feature, {
    places: 8,
    transitCards: transitTexts.length,
    transitOpener,
    savedAfterReload: 'Transit',
  });
});
