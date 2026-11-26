import { test, expect } from '../../../../e2e/support/fixtures';
import { continueAsGuest } from '../../../../e2e/support/managed-account';
import { capture, writeProof } from './evidence';

type Paint = { what: string; value: string };

// Anthony asked for every text and icon on the Openers page in white, in both
// themes, but the streak fire keeps the boards' colors. This reads the rendered color of each visible text run and each
// icon stroke and fill on the page, and the ground behind them.
for (const appearance of ['dark', 'light'] as const) {
  test(`opener-colors (${appearance}): every text and icon but the fire on the Openers page is white`, async ({
    page,
  }) => {
    const feature = `opener-colors-${appearance === 'dark' ? 'navy' : 'cream'}`;
    await page.addInitScript(
      (value) => localStorage.setItem('justgo:appearance:v1', value),
      appearance,
    );
    await continueAsGuest(page);
    await expect(
      page.getByRole('button', { name: 'Double tap to accept', exact: true }),
    ).toBeEnabled();
    await capture(page, feature, '01-page');
    const read = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="openers-page"]')!;
      const texts: Paint[] = [];
      for (const el of root.querySelectorAll<HTMLElement>('*')) {
        const own = [...el.childNodes]
          .filter((n) => n.nodeType === Node.TEXT_NODE)
          .map((n) => n.textContent?.trim())
          .join('');
        if (!own) continue;
        const box = el.getBoundingClientRect();
        // The board's visually hidden heading is a 1pt clip nobody sees.
        if (box.width <= 1 && box.height <= 1) continue;
        texts.push({ what: own, value: getComputedStyle(el).color });
      }
      const icons: Paint[] = [];
      for (const el of root.querySelectorAll<SVGElement>(
        'path, circle, rect, line, polyline',
      )) {
        const style = getComputedStyle(el);
        const svg = el.closest('svg');
        const what =
          svg?.closest('[data-testid]')?.getAttribute('data-testid') ??
          svg?.getAttribute('data-testid') ??
          'svg';
        if (style.stroke !== 'none')
          icons.push({ what: `${what} stroke`, value: style.stroke });
        if (style.fill !== 'none')
          icons.push({ what: `${what} fill`, value: style.fill });
      }
      const screen = document.querySelector('[data-testid="openers-screen"]')!;
      return {
        ground: getComputedStyle(screen).backgroundColor,
        texts,
        icons,
      };
    });
    await writeProof(feature, { appearance, ...read });
    const white = 'rgb(255, 255, 255)';
    expect(read.texts.length).toBeGreaterThanOrEqual(5);
    for (const t of read.texts)
      expect(t, t.what).toMatchObject({ value: white });
    const flame = read.icons.filter((i) => i.what === 'streak-flame fill');
    const icons = read.icons.filter((i) => i.what !== 'streak-flame fill');
    expect(icons.length).toBeGreaterThanOrEqual(6);
    for (const i of icons) expect(i, i.what).toMatchObject({ value: white });
    // The fire is the board's gradient with its peach core.
    expect(flame.map((i) => i.value)).toEqual([
      expect.stringMatching(/^url\(/),
      'rgb(252, 225, 203)',
    ]);
  });
}
