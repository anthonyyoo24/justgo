import { act, fireEvent, render, within } from '@testing-library/react-native';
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
const accessRequests = () =>
  jest
    .mocked(globalThis.fetch)
    .mock.calls.filter(([input]) => String(input).endsWith('/v1/access'));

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
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const path = new URL(String(input)).pathname;
    const bearer = new Headers(init?.headers)
      .get('Authorization')
      ?.replace('Bearer ', '');
    if (path === '/v1/access' && bearer && answers[bearer])
      return json(answers[bearer]());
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
  expect(screen.queryByText(/Switch to Annual|Upgrade to Annual/)).toBeNull();
  expect(screen.queryByText(/Apple bills|remind you/)).toBeNull();

  const opening = deferred<void>();
  jest.mocked(openSubscriptionManagement).mockReturnValue(opening.promise);
  const cancel = screen.getByRole('button', { name: 'Cancel subscription' });
  await fireEvent.press(cancel);
  await fireEvent.press(cancel);
  expect(openSubscriptionManagement).toHaveBeenCalledTimes(1);
  expect(cancel).toBeDisabled();
  await act(async () => opening.resolve());
  expect(cancel).toBeEnabled();

  jest
    .mocked(openSubscriptionManagement)
    .mockRejectedValue(new Error('SKErrorDomain 1'));
  await fireEvent.press(cancel);
  expect(showMessageToast).toHaveBeenCalledWith(
    'activity',
    'Couldn’t open subscription settings. Please try again.',
  );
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

it('restores through the App Store, then asks the API again and says what it found', async () => {
  await owner(unpaid());
  const screen = await render(<SubscriptionScreen />);
  const restore = screen.getByRole('button', { name: 'Restore Purchases' });

  const renews = Date.now() + 365 * day;
  answers[token] = () => paid(renews);
  await fireEvent.press(restore);
  await act(async () => jest.runOnlyPendingTimersAsync());
  expect(
    nativeCalls.filter((call) => call.method === 'restorePurchases'),
  ).toHaveLength(1);
  expect(accessRequests()).toHaveLength(2);
  expect(showMessageToast).toHaveBeenLastCalledWith(
    'activity',
    'Purchases restored.',
  );
  expect(within(card(screen)).getByText(`Renews ${long(renews)}`)).toBeTruthy();

  answers[token] = unpaid;
  await fireEvent.press(restore);
  await act(async () => jest.runOnlyPendingTimersAsync());
  expect(showMessageToast).toHaveBeenLastCalledWith(
    'activity',
    'No active subscription found.',
  );

  superwallNative.restoreFails();
  await fireEvent.press(restore);
  await act(async () => jest.runOnlyPendingTimersAsync());
  expect(showMessageToast).toHaveBeenLastCalledWith(
    'activity',
    'Couldn’t restore purchases. Please try again.',
  );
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
