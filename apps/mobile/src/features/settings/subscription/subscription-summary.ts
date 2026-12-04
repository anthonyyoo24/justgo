import type { AccessResponse } from '@justgo/contracts';

export const annualProductId = 'com.anthonyyoo.justgo.pro.annual';
export const monthlyProductId = 'com.anthonyyoo.justgo.pro.monthly';
const plans: Record<string, { name: string; period: 'month' | 'year' }> = {
  [annualProductId]: { name: 'Annual', period: 'year' },
  [monthlyProductId]: { name: 'Monthly', period: 'month' },
};
const day = 24 * 60 * 60_000;

export type SubscriptionSummary =
  | { kind: 'checking' | 'none' | 'unavailable' | 'free' }
  | {
      kind: 'plan';
      productId: string;
      /** `Monthly`, `Annual`, or `JustGO Pro` for a product this build does not name. */
      name: string;
      /** What the store price is per, or null when this build does not know the product. */
      period: 'month' | 'year' | null;
      /** The calendar line, such as `Renews January 3, 2027`. */
      date: string;
      /** Whole days left in a running free trial, or null outside one. */
      trialDaysLeft: number | null;
      /** Whether the plan still renews, so cancelling means something. */
      renews: boolean;
      /** Whether the plan still grants access, so it can still change. */
      active: boolean;
    };

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

/**
 * Describes the saved, API-verified answer. The date is the expiry Apple
 * verified: a renewing plan, a free trial included, is charged then, a plan
 * with auto-renew off ends then, and a plan without access ended then. A plan
 * whose auto-renew the server has not heard yet counts as renewing. Nothing
 * here grants access or reads the store.
 */
export function summarizeSubscription(
  answer: AccessResponse | null,
  hasAccess: boolean,
  now: number,
): SubscriptionSummary {
  if (!answer) return { kind: 'checking' };
  switch (answer.status) {
    case 'unpaid':
      return { kind: 'none' };
    case 'unavailable':
      return { kind: 'unavailable' };
    case 'verified':
      break;
  }
  if (!('productId' in answer)) return { kind: 'free' };
  const plan = plans[answer.productId];
  const renews = hasAccess && answer.autoRenew !== false;
  const verb = !hasAccess ? 'Ended' : renews ? 'Renews' : 'Ends';
  return {
    kind: 'plan',
    productId: answer.productId,
    name: plan?.name ?? 'JustGO Pro',
    period: plan?.period ?? null,
    date: `${verb} ${longDate(answer.expiresAt)}`,
    trialDaysLeft:
      hasAccess && answer.trial
        ? Math.max(1, Math.ceil((Date.parse(answer.expiresAt) - now) / day))
        : null,
    renews,
    active: hasAccess,
  };
}

export const trialNotice = (days: number) =>
  `${days} ${days === 1 ? 'day' : 'days'} left in your free trial.`;
