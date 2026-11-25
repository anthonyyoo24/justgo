import type { Page } from '@playwright/test';
import { test, expect } from '../../../../e2e/support/fixtures';
import { continueAsGuest } from '../../../../e2e/support/managed-account';
import { capture, writeProof } from './evidence';

type Sample = { t: number; y: number; opacity: number; id: string | null };

// Drags the opener up with the mouse, releases it, and samples the opener's
// transform and opacity on every frame from the release until the next opener
// has settled.
async function swipe(page: Page, feature: string) {
  const text = page.getByTestId('opener-text');
  await expect(text).toHaveCount(1);
  const before = await text.getAttribute('id');
  const box = (await text.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 12; step++) {
    await page.mouse.move(x, y - step * 9);
    await page.waitForTimeout(16);
  }
  await capture(page, feature, '02-dragging');
  await page.evaluate(() => {
    const read = (): Sample => {
      const opener = document.querySelector('[data-testid="opener"]');
      const style = opener ? getComputedStyle(opener) : null;
      const m = style?.transform.match(/matrix\(([^)]+)\)/);
      return {
        t: performance.now(),
        y: m ? Number(m[1]!.split(',')[5]) : 0,
        opacity: style ? Number(style.opacity) : 1,
        id: document.querySelector('[data-testid="opener-text"]')?.id ?? null,
      };
    };
    const w = window as unknown as {
      swipeSamples: Sample[];
      releasedAt: number;
    };
    w.swipeSamples = [read()];
    window.addEventListener(
      'pointerup',
      () => {
        w.releasedAt = performance.now();
      },
      { once: true, capture: true },
    );
    const start = performance.now();
    const tick = () => {
      w.swipeSamples.push(read());
      if (performance.now() - start < 1200) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.mouse.up();
  await page.waitForTimeout(1300);
  const { samples, releasedAt } = await page.evaluate(() => {
    const w = window as unknown as {
      swipeSamples: Sample[];
      releasedAt: number;
    };
    return { samples: w.swipeSamples, releasedAt: w.releasedAt };
  });
  await expect(text).not.toHaveAttribute('id', before!);
  await capture(page, feature, '03-next');
  return {
    before,
    after: await text.getAttribute('id'),
    samples,
    releasedAt,
  };
}

function summarize(samples: Sample[], releasedAt: number) {
  const release = samples[0]!;
  const leaving = samples.filter((s) => s.id === release.id);
  const after = leaving.filter((s) => s.t >= releasedAt);
  const firstMove = after.find((s) => s.y < release.y - 0.5);
  const moving = after.filter((s) => s.t >= (firstMove?.t ?? Infinity));
  // Points moved up on each frame from the first moving frame on.
  const upPerFrame = moving.map(
    (s, i) => Math.round(((moving[i - 1] ?? release).y - s.y) * 10) / 10,
  );
  const firstEntering = samples.find((s) => s.id !== release.id);
  return {
    releaseY: release.y,
    releaseOpacity: release.opacity,
    // Milliseconds from the pointer release to the first frame that moved.
    firstMoveMs: firstMove ? Math.round(firstMove.t - releasedAt) : null,
    framesStillAfterRelease: after.filter(
      (s) => s.t < (firstMove?.t ?? Infinity),
    ).length,
    upPerFrame,
    // The fastest frame of the exit, counted from its first moving frame.
    fastestFrame: upPerFrame.indexOf(Math.max(...upPerFrame)),
    neverMovesDown: leaving.every(
      (s, i) => s.y <= (leaving[i - 1] ?? release).y + 0.5,
    ),
    opacityNeverRises: leaving.every(
      (s, i) => s.opacity <= (leaving[i - 1] ?? release).opacity + 0.001,
    ),
    leaveMs: firstEntering ? Math.round(firstEntering.t - releasedAt) : null,
    settled: samples.at(-1),
  };
}

for (const appearance of ['dark', 'light'] as const) {
  test(`opener-swipe (${appearance}): a released swipe keeps moving up at once and the next opener rises`, async ({
    page,
  }) => {
    const feature = `opener-swipe-${appearance === 'dark' ? 'navy' : 'cream'}`;
    // The journeys default to Reduce Motion; this case needs the motion.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(
      (value) => localStorage.setItem('justgo:appearance:v1', value),
      appearance,
    );
    await continueAsGuest(page);
    await expect(
      page.getByRole('button', { name: 'Swipe up to skip', exact: true }),
    ).toBeEnabled();
    await capture(page, feature, '01-page');
    const { before, after, samples, releasedAt } = await swipe(page, feature);
    const summary = summarize(samples, releasedAt);
    await writeProof(feature, {
      appearance,
      before,
      after,
      ...summary,
      samples,
    });
    // Moving on the first frames after the finger lifts, never back down,
    // and fading with the move.
    // It moves within two frames of the release, fastest at the start.
    expect(summary.firstMoveMs).toBeLessThanOrEqual(40);
    expect(summary.fastestFrame).toBeLessThanOrEqual(1);
    expect(summary.neverMovesDown).toBe(true);
    expect(summary.opacityNeverRises).toBe(true);
    expect(summary.settled).toMatchObject({ y: 0, opacity: 1 });
  });
}

test('opener-swipe (reduced motion): a released swipe skips with no moving frames', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await continueAsGuest(page);
  const { before, after, samples } = await swipe(page, 'opener-swipe-reduced');
  const moving = samples.filter((s) => s.y !== 0 || s.opacity !== 1);
  expect(moving).toHaveLength(0);
  await writeProof('opener-swipe-reduced', {
    before,
    after,
    frames: samples.length,
    movingFrames: moving.length,
  });
});
