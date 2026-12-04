import type { StoreProduct } from '../../../app-support/billing/superwall';
import { annualOfferText } from './annual-offer';

const product = (
  productId: string,
  price: string,
  amount: number,
  currency: string | null = 'USD',
  locale = 'en_US',
): StoreProduct => ({ productId, price, amount, currency, locale });
const annual = (...args: [string, number, (string | null)?, string?]) =>
  product('com.anthonyyoo.justgo.pro.annual', ...args);
const monthly = (...args: [string, number, (string | null)?, string?]) =>
  product('com.anthonyyoo.justgo.pro.monthly', ...args);

it('writes the board line from the App Store prices, without a trial promise', () => {
  const text = annualOfferText(
    annual('$59.99', 59.99),
    monthly('$12.99', 12.99),
  );
  expect(text).toBe(
    '$59.99 a year, about $5 a month. That’s 61% less than paying monthly.',
  );
  expect(text).not.toMatch(/trial|free/i);
});

// Intl spaces some currencies with a no-break space.
const spaced = (text: string) => text.replace(/\u00a0/g, ' ');

it('follows the storefront currency and locale', () => {
  expect(
    spaced(
      annualOfferText(
        annual('59,99 €', 59.99, 'EUR', 'de_DE@currency=EUR'),
        monthly('12,99 €', 12.99, 'EUR', 'de_DE@currency=EUR'),
      ),
    ),
  ).toBe(
    '59,99 € a year, about 5 € a month. That’s 61% less than paying monthly.',
  );
  expect(
    annualOfferText(
      annual('¥9,800', 9800, 'JPY', 'ja_JP'),
      monthly('¥1,800', 1800, 'JPY', 'ja_JP'),
    ),
  ).toBe(
    '¥9,800 a year, about ￥817 a month. That’s 54% less than paying monthly.',
  );
});

it('leaves out what the store cannot support', () => {
  // No monthly price, a different currency, or no saving: no comparison.
  expect(annualOfferText(annual('$59.99', 59.99), undefined)).toBe(
    '$59.99 a year, about $5 a month.',
  );
  expect(
    annualOfferText(annual('$59.99', 59.99), monthly('£9.99', 9.99, 'GBP')),
  ).toBe('$59.99 a year, about $5 a month.');
  expect(annualOfferText(annual('$59.99', 59.99), monthly('$4.99', 4.99))).toBe(
    '$59.99 a year, about $5 a month.',
  );
  // No currency or an unknown one: no monthly figure.
  expect(annualOfferText(annual('$59.99', 59.99, null), undefined)).toBe(
    '$59.99 a year.',
  );
  expect(annualOfferText(annual('$59.99', 59.99, 'NOPE'), undefined)).toBe(
    '$59.99 a year.',
  );
});
