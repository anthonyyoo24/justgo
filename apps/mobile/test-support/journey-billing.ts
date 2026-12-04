import { z } from 'zod';
import type {
  PurchaseOutcome,
  StoreBilling,
  StoreProduct,
} from '../src/app-support/billing/superwall';

/** What the next purchase answers, as StoreKit would. */
export type BillingFixtureControl = {
  answerNext(kind: PurchaseOutcome['kind']): void;
};
declare global {
  var justgoBillingFixture: BillingFixtureControl | undefined;
}

// The store prices as JustGO.storekit does, in US dollars.
const catalog: Record<string, { price: string; amount: number; days: number }> =
  {
    'com.anthonyyoo.justgo.pro.monthly': {
      price: '$12.99',
      amount: 12.99,
      days: 30,
    },
    'com.anthonyyoo.justgo.pro.annual': {
      price: '$59.99',
      amount: 59.99,
      days: 365,
    },
  };
const purchaseSchema = z
  .object({
    transactionId: z.string().regex(/^[0-9]{1,32}$/),
    originalTransactionId: z.string(),
  })
  .strict();

/**
 * A web App Store for journeys. A purchase signs a sandbox transaction at the
 * fixture API's stub store for the current owner, so the app then verifies it
 * through the real `/v1/billing/verifications` route. Nothing here grants access.
 */
export function createJourneyBilling(options: {
  apiUrl: string;
  fetcher?: typeof fetch;
}): { billing: StoreBilling; control: BillingFixtureControl } {
  const api = new URL(options.apiUrl);
  const fixtures = `${api.origin}${api.pathname.replace(/\/$/, '')}/__fixtures`;
  const fetcher = options.fetcher ?? fetch;
  let owner: string | null = null;
  let next: PurchaseOutcome['kind'] = 'purchased';
  let latest: string | null = null;
  const billing: StoreBilling = {
    start: () => () => {},
    changeOwner(value) {
      owner = value;
    },
    products: (productIds) =>
      Promise.resolve(
        productIds.flatMap((productId): StoreProduct[] => {
          const product = catalog[productId];
          return product
            ? [
                {
                  productId,
                  price: product.price,
                  amount: product.amount,
                  currency: 'USD',
                  locale: 'en_US',
                },
              ]
            : [];
        }),
      ),
    async purchase(productId) {
      const kind = next;
      next = 'purchased';
      const product = catalog[productId];
      if (!product) return { kind: 'failed' };
      if (kind !== 'purchased') return { kind };
      try {
        const response = await fetcher(`${fixtures}/apple-transactions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            appAccountToken: owner,
            productId,
            expiresInDays: product.days,
          }),
          credentials: 'omit',
          cache: 'no-store',
        });
        if (!response.ok) return { kind: 'failed' };
        latest = purchaseSchema.parse(await response.json()).transactionId;
        return { kind: 'purchased', transactionId: latest };
      } catch {
        return { kind: 'failed' };
      }
    },
    restore: () => Promise.resolve({ kind: 'restored', transactionId: latest }),
    // The journey store has no paywall screen, so a presentation closes at
    // once. Access comes only from a purchase verified by the fixture API.
    present: () => Promise.resolve({ kind: 'declined' }),
  };
  return {
    billing,
    control: {
      answerNext(kind) {
        next = kind;
      },
    },
  };
}

// Metro maps AppProvider's web billing import here, only in the isolated
// journey build, after it validated the loopback fixture environment.
export function createSuperwallBilling(enabled: boolean): StoreBilling | null {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL;
  if (
    !enabled ||
    !apiUrl ||
    process.env.EXPO_PUBLIC_JUSTGO_JOURNEY_FIXTURE !== '1' ||
    process.env.NODE_ENV === 'production' ||
    new URL(apiUrl).hostname !== '127.0.0.1'
  )
    return null;
  const { billing, control } = createJourneyBilling({ apiUrl });
  globalThis.justgoBillingFixture = control;
  return billing;
}
