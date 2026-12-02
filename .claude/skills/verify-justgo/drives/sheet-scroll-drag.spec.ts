import type { Page } from '@playwright/test';
import { test, expect } from '../../../../e2e/support/fixtures';
import { signInFixture } from '../../../../e2e/support/managed-account';
import { capture, writeProof } from './evidence';

// The log sheet's content scrolls once a phone keyboard shortens it. Web has
// no software keyboard, so the drive focuses the field and shrinks the
// viewport to the space a keyboard leaves, as logkeyboard does.
const keyboardSpace = 440;
const sheetOf = (page: Page) => page.getByTestId('log-approach-sheet');

const scrollTop = (page: Page) =>
  page
    .getByTestId('log-approach-sheet-scroll')
    .evaluate((node) => Math.round(node.scrollTop));

/** The sheet's offset from its resting place, read off its transform. */
const sheetOffset = (page: Page) =>
  sheetOf(page).evaluate((node) => {
    const m = getComputedStyle(node).transform.match(/matrix\(([^)]+)\)/);
    return m ? Number(m[1]!.split(',')[5]) : 0;
  });

/**
 * Drags down from a point with the mouse, rests, then lets go. The rest makes
 * it a slow drag, which only the distance can close.
 */
async function dragFrom(
  page: Page,
  x: number,
  y: number,
  distance: number,
  alreadyDown = false,
) {
  if (!alreadyDown) {
    await page.mouse.move(x, y);
    await page.mouse.down();
  }
  const steps = Math.ceil(distance / 10);
  for (let step = 1; step <= steps; step++) {
    await page.mouse.move(x, y + (distance * step) / steps);
    await page.waitForTimeout(16);
  }
  const during = await sheetOffset(page);
  await page.waitForTimeout(150);
  await page.mouse.up();
  return during;
}

/** Swipes down from a point fast and lets go at once. */
async function swipeFrom(page: Page, x: number, y: number, distance: number) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + distance / 2);
  await page.mouse.move(x, y + distance);
  await page.mouse.up();
}

/** A point in the content's left padding, clear of every control. */
async function contentPoint(page: Page) {
  const scroll = (await page
    .getByTestId('log-approach-sheet-scroll')
    .boundingBox())!;
  return { x: scroll.x + 8, y: scroll.y + scroll.height / 2 };
}

/** The middle of the sheet's title, which drags the sheet. */
async function titlePoint(page: Page) {
  const title = (await page
    .getByTestId('log-approach-sheet-header')
    .boundingBox())!;
  return { x: title.x + title.width / 2, y: title.y + 8 };
}

async function openSheet(page: Page) {
  await page
    .getByRole('button', { name: 'Log an approach', exact: true })
    .click();
  await expect(sheetOf(page)).toBeVisible();
  await expect.poll(() => sheetOffset(page)).toBe(0);
}

for (const { appearance, motion } of [
  { appearance: 'dark', motion: true },
  { appearance: 'light', motion: false },
] as const)
  test(`sheet-scroll-drag-${appearance}: only the grabber and title drag the sheet, and only a long drag or a fast swipe closes it`, async ({
    page,
  }) => {
    const feature = `sheet-scroll-drag-${appearance}`;
    await page.emulateMedia({
      reducedMotion: motion ? 'no-preference' : 'reduce',
    });
    await page.addInitScript((value) => {
      localStorage.setItem('justgo:appearance:v1', value);
    }, appearance);
    await signInFixture(page);
    await openSheet(page);
    const sheetHeight = (await sheetOf(page).boundingBox())!.height;

    // A drag on the content never moves the sheet.
    expect(await scrollTop(page)).toBe(0);
    const start = await contentPoint(page);
    const contentDrag = await dragFrom(page, start.x, start.y, 160);
    await page.waitForTimeout(400);
    await expect(sheetOf(page)).toHaveCount(1);
    expect(await sheetOffset(page)).toBe(0);
    await capture(page, feature, '01-content-drag-stayed');

    // A title drag short of 40% of the sheet's height springs back.
    const title = await titlePoint(page);
    const shortDrag = await dragFrom(
      page,
      title.x,
      title.y,
      Math.round(sheetHeight * 0.3),
    );
    await expect.poll(() => sheetOffset(page)).toBe(0);
    await expect(sheetOf(page)).toHaveCount(1);
    await capture(page, feature, '02-short-title-drag-settled');

    // A longer one closes the sheet.
    const longDrag = await dragFrom(
      page,
      title.x,
      title.y,
      Math.round(sheetHeight * 0.5),
    );
    await expect(sheetOf(page)).toHaveCount(0);
    await capture(page, feature, '03-long-title-drag-closed');

    // A fast swipe down from the title closes it, though it is short.
    await openSheet(page);
    const swipeStart = await titlePoint(page);
    await swipeFrom(page, swipeStart.x, swipeStart.y, 60);
    await expect(sheetOf(page)).toHaveCount(0);
    await capture(page, feature, '03b-fast-title-swipe-closed');

    // The gap between the grabber and the title, and the space beside the
    // title, drag the sheet too.
    await openSheet(page);
    const strip = (await page
      .getByTestId('log-approach-sheet-handle')
      .boundingBox())!;
    const header = (await page
      .getByTestId('log-approach-sheet-header')
      .boundingBox())!;
    const panel = (await sheetOf(page).boundingBox())!;
    expect(header.y).toBeCloseTo(strip.y + strip.height, 0);
    expect(header.width).toBeCloseTo(panel.width, 0);
    const gapDrag = await dragFrom(
      page,
      panel.x + panel.width / 2,
      strip.y + strip.height + 9,
      Math.round(sheetHeight * 0.5),
    );
    await expect(sheetOf(page)).toHaveCount(0);
    await capture(page, feature, '03c-gap-drag-closed');
    await openSheet(page);
    const sideDrag = await dragFrom(
      page,
      panel.x + 10,
      header.y + header.height - 10,
      Math.round(sheetHeight * 0.5),
    );
    await expect(sheetOf(page)).toHaveCount(0);
    await capture(page, feature, '03d-side-drag-closed');

    // The keyboard space scrolls the content to its end, Log it in view.
    await openSheet(page);
    await page.getByLabel('How did you open?', { exact: true }).click();
    await page.setViewportSize({ width: 390, height: keyboardSpace });
    await expect.poll(() => scrollTop(page)).toBeGreaterThan(0);
    const scrolled = await scrollTop(page);
    await capture(page, feature, '04-keyboard-space-scrolled');

    // A drag down on the scrolled content leaves the sheet where it is.
    const inside = await contentPoint(page);
    const scrolledDrag = await dragFrom(page, inside.x, inside.y, 160);
    await page.waitForTimeout(400);
    await expect(sheetOf(page)).toHaveCount(1);
    expect(await sheetOffset(page)).toBe(0);
    await expect(
      page.getByRole('button', { name: 'Log it', exact: true }),
    ).toBeInViewport();
    await capture(page, feature, '05-scrolled-drag-stayed');

    // The grabber's strip drags the sheet closed however far it is scrolled.
    const handle = (await page
      .getByTestId('log-approach-sheet-handle')
      .boundingBox())!;
    const hx = handle.x + handle.width / 2;
    const grabberDrag = await dragFrom(page, hx, handle.y + 4, 300);
    await expect(sheetOf(page)).toHaveCount(0);
    await capture(page, feature, '06-grabber-drag-closed');

    await writeProof(feature, {
      motion,
      keyboardSpace,
      sheetHeight,
      contentDrag,
      shortDrag,
      longDrag,
      gapDrag,
      sideDrag,
      scrolled,
      scrolledDrag,
      grabberDrag,
    });
    expect(contentDrag).toBe(0);
    expect(scrolledDrag).toBe(0);
    expect(shortDrag).toBeGreaterThan(0);
    expect(longDrag).toBeGreaterThan(sheetHeight * 0.4);
    expect(grabberDrag).toBeGreaterThanOrEqual(120);
  });
