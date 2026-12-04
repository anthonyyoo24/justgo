import {
  act,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { useSuperwallStore } from 'expo-superwall';
import { PaidAccess } from '../../../app-support/access/paid-access';
import { SuperwallBilling } from '../../../app-support/billing/superwall';
import { AccountClient } from '../../../lib/network/account-client';
import { createHttpClient } from '../../../lib/network/http';
import { openSubscriptionManagement } from '../../../platform/subscriptions/open-subscriptions';
import { showMessageToast } from '../../../platform/toast/Toast';
import { MemoryStorage, deferred } from '../../../../test-support/journal';
import {
  nativeCalls,
  storeSubscription,
  superwallNative,
} from '../../../../test-support/superwall-native';
import { SubscriptionScreen } from './SubscriptionScreen';

const api = 'http://localhost:3000';
const userId = '00000000-0000-4000-8000-000000000001';
const guestId = '00000000-0000-4000-8000-000000000002';
const token = 'a'.repeat(64);
const guestToken = 'b'.repeat(64);
const day = 24 * 3_600_000;
const annual = 'com.anthonyyoo.justgo.pro.annual';
const monthly = 'com.anthonyyoo.justgo.pro.monthly';
const iso = (time: number) => new Date(time).toISOString();
const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' },
  });
const long = (time: number) =>
  new Date(time).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
const paid = (
  expiresAt: number,
  productId = annual,
  renewal: { trial?: boolean; autoRenew?: boolean } = {},
  checkedAt = Date.now(),
) => ({
  status: 'verified',
  checkedAt: iso(checkedAt),
  expiresAt: iso(expiresAt),
  source: 'subscription',
  productId,
  ...renewal,
});
const unpaid = () => ({ status: 'unpaid', checkedAt: iso(Date.now()) });

let mockAccess: PaidAccess | null;
let mockSuperwall: SuperwallBilling | null;
jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../test-support/svg'),
);
jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
  }),
}));
jest.mock('../../../platform/toast/Toast', () => ({
  showMessageToast: jest.fn(),
}));
jest.mock('../../../platform/subscriptions/open-subscriptions', () => ({
  openSubscriptionManagement: jest.fn(),
}));
jest.mock('../../../app-support/providers/AppProvider', () => ({
  useRuntime: () => ({ access: mockAccess, superwall: mockSuperwall }),
}));

let answers: Record<string, () => unknown>;
// The API's answer to a posted transaction, or a failing status and its code.
let verify: (transactionId: string) => unknown;
const accessRequests = () =>
  jest
    .mocked(globalThis.fetch)
    .mock.calls.filter(([input]) => String(input).endsWith('/v1/access'));
const verifications = () =>
  jest
    .mocked(globalThis.fetch)
    .mock.calls.filter(([input]) =>
      String(input).endsWith('/v1/billing/verifications'),
    )
    .map(([, init]) => JSON.parse(String(init?.body)) as unknown);
const purchases = () =>
  nativeCalls
    .filter((call) => call.method === 'purchase')
    .map((call) => call.args[0]);
const settle = () => act(async () => jest.runOnlyPendingTimersAsync());
const toasts = () =>
  jest.mocked(showMessageToast).mock.calls.map(([, message]) => message);
// Only a finished upgrade or restore shows the saved check.
const icons = () =>
  jest.mocked(showMessageToast).mock.calls.map(([, , icon]) => icon ?? 'alert');

async function owner(access: unknown, kind: 'account' | 'guest' = 'account') {
  answers[kind === 'account' ? token : guestToken] = () => access;
  mockAccess!.changeOwner({ id: kind === 'account' ? userId : guestId, kind });
  await mockAccess!.refresh();
}

const client = (id: string, bearer: string) => {
  const accounts = new AccountClient(createHttpClient(api), {
    current: () => ({ userId: id, token: bearer }),
    renew: async () => ({ userId: id, token: bearer }),
    reject: () => {},
  });
  accounts.changeAccount(id);
  return accounts;
};

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['performance', 'queueMicrotask'] });
  jest.setSystemTime(Date.parse('2026-12-03T12:00:00.000Z'));
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.mocked(openSubscriptionManagement).mockReset();
  jest.mocked(showMessageToast).mockClear();
  superwallNative.reset();
  superwallNative.sells([
    { productIdentifier: annual, localizedPrice: '$59.99' },
    { productIdentifier: monthly, localizedPrice: '$12.99' },
  ]);
  useSuperwallStore.setState({ isConfigured: true, isLoading: false });
  answers = { [token]: unpaid, [guestToken]: unpaid };
  verify = unpaid;
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const path = new URL(String(input)).pathname;
    const bearer = new Headers(init?.headers)
      .get('Authorization')
      ?.replace('Bearer ', '');
    if (path === '/v1/access' && bearer && answers[bearer])
      return json(answers[bearer]());
    if (path === '/v1/billing/verifications' && bearer) {
      const answer = verify(
        (JSON.parse(String(init?.body)) as { transactionId: string })
          .transactionId,
      );
      return Array.isArray(answer)
        ? new Response(
            JSON.stringify({ code: answer[1], requestId: 'request-1' }),
            {
              status: answer[0] as number,
              headers: { 'Content-Type': 'application/json' },
            },
          )
        : json(answer);
    }
    throw new Error(`Unexpected fixture request: ${path}`);
  });
  const guests = client(guestId, guestToken);
  mockAccess = new PaidAccess({
    url: api,
    storage: new MemoryStorage(),
    client: client(userId, token),
    guestClient: {
      request: (path, schema, options) => guests.request(path, schema, options),
    },
  });
  mockSuperwall = new SuperwallBilling();
});
afterEach(async () => {
  await jest.runOnlyPendingTimersAsync();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const card = (screen: Awaited<ReturnType<typeof render>>) =>
  screen.getByTestId('subscription-plan-card');

it('shows a subscribed account its plan, store price and renewal date, and opens Apple to cancel', async () => {
  const renews = Date.now() + 31 * day;
  await owner(paid(renews, monthly));
  const screen = await render(<SubscriptionScreen />);
  expect(
    screen.getByRole('header', { name: 'Manage subscription' }),
  ).toBeTruthy();
  const plan = within(card(screen));
  expect(plan.getByText('CURRENT PLAN')).toBeTruthy();
  expect(plan.getByText('Monthly')).toBeTruthy();
  expect(await plan.findByText('$12.99 a month')).toBeTruthy();
  expect(plan.getByText(`Renews ${long(renews)}`)).toBeTruthy();
  expect(card(screen)).toHaveProp(
    'accessibilityLabel',
    `Current plan, Monthly, $12.99 a month, Renews ${long(renews)}`,
  );
  expect(screen.queryByText(/free trial/)).toBeNull();
  expect(screen.queryByText(/Apple bills|remind you/)).toBeNull();

  // Apple's sheet stays open until the customer closes it. Then the API says
  // whether renewal stopped.
  const opening = deferred<void>();
  jest.mocked(openSubscriptionManagement).mockReturnValue(opening.promise);
  const cancel = screen.getByRole('button', { name: 'Cancel subscription' });
  await fireEvent.press(cancel);
  await fireEvent.press(cancel);
  expect(openSubscriptionManagement).toHaveBeenCalledTimes(1);
  expect(cancel).toBeDisabled();
  expect(accessRequests()).toHaveLength(1);
  answers[token] = () => paid(renews, monthly, { autoRenew: false });
  await act(async () => opening.resolve());
  await settle();
  expect(accessRequests()).toHaveLength(2);
  expect(within(card(screen)).getByText(`Ends ${long(renews)}`)).toBeTruthy();
  expect(
    screen.queryByRole('button', { name: 'Cancel subscription' }),
  ).toBeNull();
  expect(showMessageToast).not.toHaveBeenCalled();
});

it('says when Apple’s subscription sheet cannot open, and implies no cancellation', async () => {
  const renews = Date.now() + 31 * day;
  await owner(paid(renews, monthly));
  const screen = await render(<SubscriptionScreen />);
  const cancel = screen.getByRole('button', { name: 'Cancel subscription' });

  jest
    .mocked(openSubscriptionManagement)
    .mockRejectedValue(new Error('SKErrorDomain 1'));
  await fireEvent.press(cancel);
  await settle();
  expect(showMessageToast).toHaveBeenCalledWith(
    'activity',
    'Couldn’t open subscription settings. Please try again.',
  );
  expect(accessRequests()).toHaveLength(1);
  expect(cancel).toBeEnabled();
  expect(within(card(screen)).getByText(`Renews ${long(renews)}`)).toBeTruthy();
});

it('shows a free trial notice above the annual card, with the first charge date and no reminder line', async () => {
  const charges = Date.now() + 6 * day - 3_600_000;
  await owner(paid(charges, annual, { trial: true, autoRenew: true }));
  const screen = await render(<SubscriptionScreen />);
  const notice = screen.getByRole('status');
  expect(
    within(notice).getByText('6 days left in your free trial.'),
  ).toBeTruthy();
  expect(StyleSheet.flatten(notice.props.style)).toMatchObject({
    backgroundColor: '#FCE1CB',
    borderRadius: 18,
  });
  expect(screen.queryByText(/remind/)).toBeNull();
  const plan = within(card(screen));
  expect(plan.getByText('Annual')).toBeTruthy();
  expect(await plan.findByText('$59.99 a year')).toBeTruthy();
  expect(plan.getByText(`Renews ${long(charges)}`)).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Cancel subscription' }),
  ).toBeTruthy();

  await screen.unmount();
  answers[token] = () => paid(Date.now() + day / 2, annual, { trial: true });
  await act(async () => mockAccess!.recheck());
  const last = await render(<SubscriptionScreen />);
  expect(last.getByText('1 day left in your free trial.')).toBeTruthy();
});

it('shows an expired plan as ended, and a cancelled one as ending, without a Cancel button', async () => {
  // Verified a week ago for a month that ended yesterday.
  const ended = Date.now() - day;
  jest.setSystemTime(Date.now() - 7 * day);
  await owner(paid(ended, annual, { autoRenew: true }));
  jest.setSystemTime(Date.now() + 7 * day);
  const screen = await render(<SubscriptionScreen />);
  expect(within(card(screen)).getByText(`Ended ${long(ended)}`)).toBeTruthy();
  expect(screen.queryByRole('status')).toBeNull();
  expect(
    screen.queryByRole('button', { name: 'Cancel subscription' }),
  ).toBeNull();
  expect(
    screen.getByRole('button', { name: 'Restore Purchases' }),
  ).toBeTruthy();
  await screen.unmount();

  const ends = Date.now() + 20 * day;
  answers[token] = () => paid(ends, annual, { autoRenew: false });
  await act(async () => mockAccess!.recheck());
  const cancelled = await render(<SubscriptionScreen />);
  expect(within(card(cancelled)).getByText(`Ends ${long(ends)}`)).toBeTruthy();
  expect(
    cancelled.queryByRole('button', { name: 'Cancel subscription' }),
  ).toBeNull();
});

it("reads a guest's plan through its guest account, and offers a guest with none only Restore Purchases", async () => {
  const renews = Date.now() + 200 * day;
  await owner(paid(renews), 'guest');
  const screen = await render(<SubscriptionScreen />);
  expect(within(card(screen)).getByText('Annual')).toBeTruthy();
  expect(within(card(screen)).getByText(`Renews ${long(renews)}`)).toBeTruthy();
  expect(accessRequests()).toHaveLength(1);
  await screen.unmount();

  answers[guestToken] = unpaid;
  await act(async () => mockAccess!.recheck());
  const none = await render(<SubscriptionScreen />);
  expect(within(card(none)).getByText('No subscription')).toBeTruthy();
  expect(within(card(none)).queryByText(/Renews|Ended/)).toBeNull();
  expect(
    none
      .getAllByRole('button')
      .map((button) => button.props.accessibilityLabel),
  ).toEqual(['Back', undefined]);
  expect(none.getByRole('button', { name: 'Restore Purchases' })).toBeTruthy();
});

it('offers a monthly subscriber Annual at the store’s prices, with no trial promise', async () => {
  await owner(paid(Date.now() + 20 * day, monthly));
  const screen = await render(<SubscriptionScreen />);
  expect(await screen.findByText('Switch to Annual')).toBeTruthy();
  expect(
    screen.getByText(
      '$59.99 a year, about $5 a month. That’s 61% less than paying monthly.',
    ),
  ).toBeTruthy();
  expect(screen.queryByText(/trial|free/i)).toBeNull();
  const upgrade = screen.getByRole('button', { name: 'Upgrade to Annual' });
  expect(upgrade).toHaveProp(
    'accessibilityHint',
    "Opens Apple's purchase sheet",
  );
  // The offer is its own VoiceOver stop, outside the plan's.
  expect(within(card(screen)).queryByText('Switch to Annual')).toBeNull();
  expect(
    StyleSheet.flatten(
      screen.getByTestId('subscription-annual-offer').props.style,
    ),
  ).toMatchObject({
    backgroundColor: '#FCE1CB',
    borderRadius: 16,
    padding: 14,
  });
  expect(StyleSheet.flatten(upgrade.props.style)).toMatchObject({
    backgroundColor: '#102C49',
    minHeight: 48,
  });
  await screen.unmount();

  // Annual, an ended month and a store without Annual offer nothing.
  for (const [answer, sells] of [
    [paid(Date.now() + 20 * day, annual), true],
    [paid(Date.now() - day, monthly), true],
    [paid(Date.now() + 20 * day, monthly), false],
  ] as const) {
    answers[token] = () => answer;
    superwallNative.sells(
      sells
        ? [
            { productIdentifier: annual, localizedPrice: '$59.99' },
            { productIdentifier: monthly, localizedPrice: '$12.99' },
          ]
        : [{ productIdentifier: monthly, localizedPrice: '$12.99' }],
    );
    await act(async () => mockAccess!.recheck());
    const other = await render(<SubscriptionScreen />);
    await settle();
    expect(other.queryByText('Switch to Annual')).toBeNull();
    await other.unmount();
  }
});

it('upgrades to Annual through the App Store and moves the card only on the API’s verification', async () => {
  const renews = Date.now() + 20 * day;
  await owner(paid(renews, monthly));
  const screen = await render(<SubscriptionScreen />);
  const upgrade = await screen.findByRole('button', {
    name: 'Upgrade to Annual',
  });
  const press = async () => {
    await fireEvent.press(
      screen.getByRole('button', { name: /Upgrade to Annual|Upgrading…/ }),
    );
    await settle();
  };

  // Closing Apple's sheet says enough. Waiting and failing say so.
  superwallNative.purchaseAnswers({ type: 'cancelled' });
  await press();
  superwallNative.purchaseAnswers({ type: 'pending' });
  await press();
  superwallNative.purchaseAnswers({ type: 'failed', error: 'StoreKit' });
  await press();
  expect(toasts()).toEqual([
    'Your upgrade is waiting for approval.',
    'Couldn’t upgrade. Please try again.',
  ]);
  expect(verifications()).toEqual([]);

  // Apple charged, but the API has not verified it or gives it to another
  // account: the card stays Monthly.
  superwallNative.purchaseAnswers({ type: 'purchased' });
  verify = unpaid;
  await press();
  verify = () => [409, 'CONFLICT'];
  await press();
  verify = () => [503, 'UNAVAILABLE'];
  await press();
  expect(toasts().slice(2)).toEqual([
    'Couldn’t confirm your upgrade yet. Try Restore Purchases in a moment.',
    'This subscription belongs to another JustGO account.',
    'Couldn’t confirm your upgrade yet. Try Restore Purchases in a moment.',
  ]);
  expect(within(card(screen)).getByText('Monthly')).toBeTruthy();

  // One purchase at a time, then the verified answer moves the card.
  const annualRenews = Date.now() + 365 * day;
  verify = () => paid(annualRenews, annual);
  answers[token] = () => paid(annualRenews, annual);
  const sheet = deferred<{ type: 'purchased' }>();
  superwallNative.purchaseAnswers(sheet.promise);
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  await fireEvent.press(upgrade);
  const busy = screen.getByRole('button', { name: 'Upgrading…' });
  expect(busy).toBeDisabled();
  await fireEvent.press(busy);
  await act(async () => sheet.resolve({ type: 'purchased' }));
  await settle();
  expect(purchases()).toEqual(Array(7).fill(annual));
  expect(verifications().at(-1)).toEqual({
    transactionId: superwallNative.subscriptions().at(-1)!.transactionId,
  });
  await waitFor(() =>
    expect(toasts().at(-1)).toBe('You’re on the Annual plan.'),
  );
  expect(icons()).toEqual([
    'alert',
    'alert',
    'alert',
    'alert',
    'alert',
    'saved',
  ]);
  expect(within(card(screen)).getByText('Annual')).toBeTruthy();
  expect(
    within(card(screen)).getByText(`Renews ${long(annualRenews)}`),
  ).toBeTruthy();
  expect(screen.queryByText('Switch to Annual')).toBeNull();
});

it('verifies a purchase that finishes after the screen closes, without a toast', async () => {
  await owner(paid(Date.now() + 20 * day, monthly));
  const screen = await render(<SubscriptionScreen />);
  const sheet = deferred<{ type: 'purchased' }>();
  superwallNative.purchaseAnswers(sheet.promise);
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Upgrade to Annual' }),
  );
  await screen.unmount();
  verify = () => paid(Date.now() + 365 * day, annual);
  answers[token] = () => paid(Date.now() + 365 * day, annual);
  await act(async () => sheet.resolve({ type: 'purchased' }));
  await settle();
  expect(verifications()).toHaveLength(1);
  expect(mockAccess!.answer()).toMatchObject({ productId: annual });
  expect(showMessageToast).not.toHaveBeenCalled();
});

it('restores through the App Store, sends the newest transaction to the API and says what it found', async () => {
  await owner(unpaid());
  const screen = await render(<SubscriptionScreen />);
  const restore = screen.getByRole('button', { name: 'Restore Purchases' });
  const press = async () => {
    await fireEvent.press(restore);
    await settle();
  };

  // No subscription in this Apple account's history: nothing to send.
  await press();
  expect(verifications()).toEqual([]);

  const renews = Date.now() + 365 * day;
  const found = storeSubscription(annual);
  superwallNative.holds([found]);
  verify = () => paid(renews);
  answers[token] = () => paid(renews);
  await press();
  expect(verifications()).toEqual([{ transactionId: found.transactionId }]);
  expect(within(card(screen)).getByText(`Renews ${long(renews)}`)).toBeTruthy();

  verify = unpaid;
  await press();
  verify = () => [409, 'CONFLICT'];
  await press();
  verify = () => [503, 'UNAVAILABLE'];
  await press();
  superwallNative.restoreFails();
  await press();
  expect(
    nativeCalls.filter((call) => call.method === 'restorePurchases'),
  ).toHaveLength(6);
  expect(toasts()).toEqual([
    'No active subscription found.',
    'Purchases restored.',
    'No active subscription found.',
    'This subscription belongs to another JustGO account.',
    'Couldn’t restore purchases. Please try again.',
    'Couldn’t restore purchases. Please try again.',
  ]);
  expect(icons()).toEqual([
    'alert',
    'saved',
    'alert',
    'alert',
    'alert',
    'alert',
  ]);
});

it('hides the price when the store has no answer and Restore Purchases without Superwall, as on the web', async () => {
  superwallNative.sells([]);
  await owner(paid(Date.now() + 10 * day));
  const screen = await render(<SubscriptionScreen />);
  await act(async () => jest.runOnlyPendingTimersAsync());
  expect(within(card(screen)).queryByText(/\$/)).toBeNull();
  await screen.unmount();

  mockSuperwall = null;
  const web = await render(<SubscriptionScreen />);
  expect(within(card(web)).getByText('Annual')).toBeTruthy();
  expect(web.queryByRole('button', { name: 'Restore Purchases' })).toBeNull();
  expect(web.getByRole('button', { name: 'Cancel subscription' })).toBeTruthy();
});

it('says subscriptions are off without billing and offers no subscription actions', async () => {
  mockAccess = null;
  mockSuperwall = null;
  const screen = await render(<SubscriptionScreen />);
  expect(screen.getByText('Subscriptions are off in this build')).toBeTruthy();
  expect(screen.queryByTestId('subscription-plan-card')).toBeNull();
  expect(
    screen
      .getAllByRole('button')
      .map((button) => button.props.accessibilityLabel),
  ).toEqual(['Back']);
});
