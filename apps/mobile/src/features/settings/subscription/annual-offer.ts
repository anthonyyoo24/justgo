import type { StoreProduct } from '../../../app-support/billing/superwall';

const wholeCurrency = (product: StoreProduct, amount: number) => {
  if (!product.currency) return null;
  try {
    // StoreKit names locales as `en_US`, sometimes with `@currency=USD`.
    const locale = product.locale.replace(/@.*/, '').replace('_', '-');
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: product.currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return null;
  }
};

/**
 * The Switch to Annual line, such as `$59.99 a year, about $5 a month. That’s
 * 61% less than paying monthly.`, from the App Store's own prices. It promises
 * no free trial, because Apple gives the intro offer once per subscription
 * group and a monthly subscriber has already used it.
 */
export function annualOfferText(
  annual: StoreProduct,
  monthly: StoreProduct | undefined,
) {
  const perMonth = wholeCurrency(annual, annual.amount / 12);
  const saving =
    monthly && monthly.currency === annual.currency && monthly.amount > 0
      ? Math.floor((1 - annual.amount / (12 * monthly.amount)) * 100)
      : 0;
  return [
    `${annual.price} a year${perMonth ? `, about ${perMonth} a month` : ''}.`,
    saving > 0 ? `That’s ${saving}% less than paying monthly.` : null,
  ]
    .filter(Boolean)
    .join(' ');
}
