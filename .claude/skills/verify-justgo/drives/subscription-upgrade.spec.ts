import type { Page } from '@playwright/test';
import { test, expect } from '../../../../e2e/support/fixtures';
import { journeyApiUrl } from '../../../../e2e/support/environment';
import { signInFixture } from '../../../../e2e/support/managed-account';
import { capture, writeProof } from './evidence';

// Needs EXPO_PUBLIC_BILLING_ENABLED=true and JUSTGO_FIXTURE_BILLING=on.
const monthly = 'com.anthonyyoo.justgo.pro.monthly';
const annual = 'com.anthonyyoo.justgo.pro.annual';

const toast = (page: Page, text: string) =>
  expect(page.getByText(text, { exact: true })).toBeVisible();

for (const appearance of ['dark', 'light'] as const) {
  const theme = appearance === 'dark' ? 'navy' : 'cream';
  test(`subscription upgrade (${theme}): Monthly offers Annual, and a verified upgrade moves the card to Annual`, async ({
    page,
    fixtureDatabase,
    browser,
  }) => {
    const account = await signInFixture(page, { provider: 'apple' });
    const sale = await page.request.post(
      `${journeyApiUrl}/__fixtures/apple-transactions`,
      { data: { productId: monthly, expiresInDays: 30 } },
    );
    expect(sale.ok()).toBe(true);
    const { transactionId } = (await sale.json()) as { transactionId: string };
    expect(
      (
        await page.request.post(`${journeyApiUrl}/v1/billing/verifications`, {
          headers: { authorization: `Bearer ${account.token}` },
          data: { transactionId },
        })
      ).ok(),
    ).toBe(true);
    // The first page saved its pre-purchase answer for five minutes, so a
    // second phone signs in to the same account and checks access afresh.
    const { baseURL } = test.info().project.use;
    const second = await browser.newContext({
      ...(baseURL ? { baseURL } : {}),
      viewport: { width: 390, height: 844 },
    });
    const phone = await second.newPage();
    await phone.addInitScript(
      (value) => localStorage.setItem('justgo:appearance:v1', value),
      appearance,
    );
    await signInFixture(phone, {
      provider: 'apple',
      subjectHandle: account.subjectHandle,
    });
    await phone
      .getByRole('link', { name: 'Open Settings', exact: true })
      .click();
    await phone
      .getByRole('link', { name: 'Manage subscriptions', exact: true })
      .click();
    await expect(phone).toHaveURL(/\/subscription$/);
    const card = phone.getByTestId('subscription-plan-card');
    await expect(card).toContainText('Monthly');
    await expect(card).toContainText('$12.99');
    const offer = phone.getByTestId('subscription-annual-offer');
    await expect(offer).toContainText('Switch to Annual');
    await expect(offer).toContainText(
      '$59.99 a year, about $5 a month. That’s 61% less than paying monthly.',
    );
    const upgrade = phone.getByRole('button', {
      name: 'Upgrade to Annual',
      exact: true,
    });
    await expect(upgrade).toBeVisible();
    await capture(phone, `upgrade-${theme}`, '01-monthly-offer');
    const styles = await phone.evaluate(() => {
      const read = (el: Element | null) =>
        el
          ? (({
              color,
              backgroundColor,
              borderColor,
              borderRadius,
              borderWidth,
              fontSize,
              fontWeight,
              fontFamily,
              paddingTop,
              paddingLeft,
            }) => ({
              color,
              backgroundColor,
              borderColor,
              borderRadius,
              borderWidth,
              fontSize,
              fontWeight,
              fontFamily,
              paddingTop,
              paddingLeft,
            }))(getComputedStyle(el))
          : null;
      const offer = document.querySelector(
        '[data-testid="subscription-annual-offer"]',
      );
      const button = offer?.querySelector('[role="button"]') ?? null;
      return {
        offer: read(offer),
        texts: offer
          ? [...offer.querySelectorAll('div[dir="auto"]')].map((el) => ({
              text: el.textContent,
              ...read(el),
            }))
          : [],
        button: read(button),
        icon: offer?.querySelector('svg')?.outerHTML.slice(0, 200) ?? null,
      };
    });

    // StoreKit's own answers: a cancelled sheet says nothing, a pending one waits.
    for (const kind of ['cancelled', 'pending'] as const) {
      await phone.evaluate(
        (value) =>
          (
            globalThis as {
              justgoBillingFixture?: { answerNext(kind: string): void };
            }
          ).justgoBillingFixture?.answerNext(value),
        kind,
      );
      await upgrade.click();
      if (kind === 'pending')
        await toast(phone, 'Your upgrade is waiting for approval.');
      await expect(card).toContainText('Monthly');
      await expect(upgrade).toBeEnabled();
    }
    await capture(phone, `upgrade-${theme}`, '02-pending');

    await upgrade.click();
    await toast(phone, 'You’re on the Annual plan.');
    await expect(card).toContainText('Annual');
    await expect(card).toContainText('$59.99');
    await expect(offer).toHaveCount(0);
    await capture(phone, `upgrade-${theme}`, '03-annual');
    const saved = (
      await fixtureDatabase.query<{
        product_id: string;
        expires_at: Date;
        latest_transaction_id: string;
      }>(
        'select product_id, expires_at, latest_transaction_id from justgo.app_store_subscriptions where user_id=$1 order by expires_at',
        [account.userId],
      )
    ).rows;
    await writeProof(`upgrade-${theme}`, {
      entryPoint: 'Home > Open Settings > Manage subscriptions',
      planCard: await card.getAttribute('aria-label'),
      styles,
      savedSubscriptions: saved.map((row) => ({
        product: row.product_id,
        expiresAt: row.expires_at,
      })),
    });
    await second.close();
    expect(saved.map((row) => row.product_id)).toEqual([monthly, annual]);
    // Fixture teardown does not know app_store_subscriptions yet.
    await fixtureDatabase.query(
      'delete from justgo.app_store_subscriptions where user_id=$1',
      [account.userId],
    );
  });
}
