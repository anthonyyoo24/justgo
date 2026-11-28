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

/** Drags down from a point with the mouse, then lets go. */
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
  await page.mouse.up();
  return during;
}

/** A point in the content's left padding, clear of every control. */
async function contentPoint(page: Page) {
  const scroll = (await page
    .getByTestId('log-approach-sheet-scroll')
    .boundingBox())!;
  return { x: scroll.x + 8, y: scroll.y + scroll.height / 2 };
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
  test(`sheet-scroll-drag-${appearance}: a drag on scrolled content leaves the sheet, the grabber still closes it`, async ({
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

    // With the full height, the content cannot scroll, so a drag on it closes.
    expect(await scrollTop(page)).toBe(0);
    const start = await contentPoint(page);
    const fullDrag = await dragFrom(page, start.x, start.y, 160);
    await expect(sheetOf(page)).toHaveCount(0);
    await capture(page, feature, '01-content-drag-closed');

    // The keyboard space scrolls the content to its end, Log it in view.
    await openSheet(page);
    await page.getByLabel('How did you open?', { exact: true }).click();
    await page.setViewportSize({ width: 390, height: keyboardSpace });
    await expect.poll(() => scrollTop(page)).toBeGreaterThan(0);
    const scrolled = await scrollTop(page);
    await capture(page, feature, '02-keyboard-space-scrolled');

    // A drag down on the scrolled content leaves the sheet where it is.
    const inside = await contentPoint(page);
    const scrolledDrag = await dragFrom(page, inside.x, inside.y, 160);
    await page.waitForTimeout(400);
    await expect(sheetOf(page)).toHaveCount(1);
    expect(await sheetOffset(page)).toBe(0);
    await expect(
      page.getByRole('button', { name: 'Log it', exact: true }),
    ).toBeInViewport();
    await capture(page, feature, '03-scrolled-drag-stayed');

    // The grabber's strip drags the sheet closed however far it is scrolled.
    // A finger's moves keep their first target, but a web mouse's moves
    // target whatever lies under it, so the drag first claims inside the
    // 15 px strip and then pulls on.
    const handle = (await page
      .getByTestId('log-approach-sheet-handle')
      .boundingBox())!;
    const hx = handle.x + handle.width / 2;
    await page.mouse.move(hx, handle.y + 2);
    await page.mouse.down();
    await page.mouse.move(hx, handle.y + 12);
    await page.waitForTimeout(16);
    const grabberDrag = await dragFrom(page, hx, handle.y + 12, 150, true);
    await expect(sheetOf(page)).toHaveCount(0);
    await capture(page, feature, '04-grabber-drag-closed');

    await writeProof(feature, {
      motion,
      keyboardSpace,
      fullDrag,
      scrolled,
      scrolledDrag,
      grabberDrag,
    });
    expect(scrolledDrag).toBe(0);
    expect(grabberDrag).toBeGreaterThanOrEqual(100);
  });
