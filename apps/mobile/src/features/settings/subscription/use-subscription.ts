import { useEffect, useState, useSyncExternalStore } from 'react';
import type { PaidAccess } from '../../../app-support/access/paid-access';
import type { SuperwallBilling } from '../../../app-support/billing/superwall';
import { summarizeSubscription } from './subscription-summary';

const noSubscription = () => () => {};
const none = () => null;

/**
 * The saved subscription of the current owner, or null when billing is off.
 * Trial days count from when the screen opened.
 */
export function useSubscription(access: PaidAccess | null) {
  const [openedAt] = useState(Date.now);
  const answer = useSyncExternalStore(
    access ? (listener) => access.subscribe(listener) : noSubscription,
    access ? () => access.answer() : none,
    access ? () => access.answer() : none,
  );
  return access
    ? summarizeSubscription(answer, access.hasAccess(), openedAt)
    : null;
}

/**
 * The App Store's localized price of the plan, or null until the store
 * answers, on the web, and when it cannot say. The app never writes a price
 * of its own.
 */
export function useStorePrice(
  billing: SuperwallBilling | null,
  productId: string | null,
) {
  const [answer, setAnswer] = useState<{
    productId: string;
    price: string | null;
  } | null>(null);
  useEffect(() => {
    if (!billing || !productId) return;
    let current = true;
    // price() resolves null on any store failure.
    void billing.price(productId).then((price) => {
      if (current) setAnswer({ productId, price });
    });
    return () => {
      current = false;
    };
  }, [billing, productId]);
  return answer?.productId === productId ? answer.price : null;
}
