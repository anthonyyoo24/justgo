import { useEffect, useState, useSyncExternalStore } from 'react';
import type { PaidAccess } from '../../../app-support/access/paid-access';
import type {
  StoreBilling,
  StoreProduct,
} from '../../../app-support/billing/superwall';
import { summarizeSubscription } from './subscription-summary';

const noSubscription = () => () => {};
const noAnswer = () => null;
const none: StoreProduct[] = [];

/**
 * The saved subscription of the current owner, or null when billing is off.
 * Trial days count from when the screen opened.
 */
export function useSubscription(access: PaidAccess | null) {
  const [openedAt] = useState(Date.now);
  const answer = useSyncExternalStore(
    access ? (listener) => access.subscribe(listener) : noSubscription,
    access ? () => access.answer() : noAnswer,
    access ? () => access.answer() : noAnswer,
  );
  return access
    ? summarizeSubscription(answer, access.hasAccess(), openedAt)
    : null;
}

/**
 * The App Store's answer for these products, empty until the store answers,
 * on the web, and when it cannot say. The app never writes a price of its own.
 */
export function useStoreProducts(
  billing: StoreBilling | null,
  productIds: readonly string[],
) {
  const key = productIds.join(' ');
  const [answer, setAnswer] = useState<{
    key: string;
    products: StoreProduct[];
  } | null>(null);
  useEffect(() => {
    if (!billing || !key) return;
    let current = true;
    // products() resolves empty on any store failure.
    void billing.products(key.split(' ')).then((products) => {
      if (current) setAnswer({ key, products });
    });
    return () => {
      current = false;
    };
  }, [billing, key]);
  return answer?.key === key ? answer.products : none;
}
