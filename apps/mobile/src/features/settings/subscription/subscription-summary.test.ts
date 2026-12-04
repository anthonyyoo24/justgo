import type { AccessResponse } from '@justgo/contracts';
import { summarizeSubscription, trialNotice } from './subscription-summary';

const now = Date.parse('2026-12-03T12:00:00.000Z');
const day = 24 * 3_600_000;
const iso = (time: number) => new Date(time).toISOString();
const long = (time: number) =>
  new Date(time).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
const paid = (
  expiresAt: number,
  extra: Partial<{
    productId: string;
    trial: boolean;
    autoRenew: boolean;
  }> = {},
): AccessResponse => ({
  status: 'verified',
  checkedAt: iso(now),
  expiresAt: iso(expiresAt),
  source: 'subscription',
  productId: 'com.anthonyyoo.justgo.pro.monthly',
  ...extra,
});

it('names the plan, its store period and the date Apple verified', () => {
  const renews = now + 31 * day;
  expect(summarizeSubscription(paid(renews), true, now)).toEqual({
    kind: 'plan',
    productId: 'com.anthonyyoo.justgo.pro.monthly',
    name: 'Monthly',
    period: 'month',
    date: `Renews ${long(renews)}`,
    trialDaysLeft: null,
    renews: true,
    active: true,
  });
  expect(
    summarizeSubscription(
      paid(renews, { productId: 'com.anthonyyoo.justgo.pro.annual' }),
      true,
      now,
    ),
  ).toMatchObject({ name: 'Annual', period: 'year' });
  expect(
    summarizeSubscription(
      paid(renews, { productId: 'justgo.other' }),
      true,
      now,
    ),
  ).toMatchObject({ name: 'JustGO Pro', period: null });
});

it('counts whole trial days up, renews a trial at its first charge and ends a plan with renewal off', () => {
  const trial = (left: number, autoRenew?: boolean) =>
    summarizeSubscription(
      paid(now + left, {
        trial: true,
        ...(autoRenew === undefined ? {} : { autoRenew }),
      }),
      true,
      now,
    );
  expect(trial(6 * day - 1)).toMatchObject({ trialDaysLeft: 6, renews: true });
  expect(trial(6 * day)).toMatchObject({ trialDaysLeft: 6 });
  expect(trial(6 * day + 1)).toMatchObject({ trialDaysLeft: 7 });
  expect(trial(60_000)).toMatchObject({ trialDaysLeft: 1 });
  expect(trial(6 * day, false)).toMatchObject({
    trialDaysLeft: 6,
    renews: false,
    date: `Ends ${long(now + 6 * day)}`,
  });
  expect(trialNotice(6)).toBe('6 days left in your free trial.');
  expect(trialNotice(1)).toBe('1 day left in your free trial.');
});

it('shows a plan without access as ended, with no trial and nothing to cancel', () => {
  const ended = now - day;
  expect(
    summarizeSubscription(
      paid(ended, { trial: true, autoRenew: true }),
      false,
      now,
    ),
  ).toMatchObject({
    date: `Ended ${long(ended)}`,
    trialDaysLeft: null,
    renews: false,
    active: false,
  });
});

it('tells checking, no plan and free beta access apart', () => {
  expect(summarizeSubscription(null, false, now)).toEqual({ kind: 'checking' });
  expect(
    summarizeSubscription(
      { status: 'unpaid', checkedAt: iso(now) },
      false,
      now,
    ),
  ).toEqual({ kind: 'none' });
  expect(
    summarizeSubscription(
      { status: 'unavailable', checkedAt: iso(now) },
      false,
      now,
    ),
  ).toEqual({ kind: 'unavailable' });
  expect(
    summarizeSubscription(
      {
        status: 'verified',
        checkedAt: iso(now),
        expiresAt: iso(now + day),
        source: 'free_beta',
      },
      true,
      now,
    ),
  ).toEqual({ kind: 'free' });
});
