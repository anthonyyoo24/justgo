import { useSuperwallStore } from 'expo-superwall';
import { Linking } from 'react-native';
import {
  nativeCalls,
  storeSubscription,
  superwallNative,
} from '../../../test-support/superwall-native';
import {
  SuperwallBilling,
  createSuperwallBilling,
  superwallApiKey,
  superwallOptions,
} from './superwall';
import { createSuperwallBilling as createWebSuperwallBilling } from './superwall.web';

const owner = '3f8f2d1e-6b7a-4c52-9a0e-2d4b8c1f7e90';
const other = '9c1d7e2a-0b4f-4e8d-8a6c-5f3e2b1a0d97';
// What the store may ask the native module. Anything else, such as
// setUserAttributes, handleDeepLink or setEventTrackingBehavior, fails.
const allowedNative = new Set([
  'addListener',
  'configure',
  'getCustomerInfo',
  'getSubscriptionStatus',
  'getUserAttributes',
  'identify',
  'products',
  'purchase',
  'reset',
  'restorePurchases',
]);

const settle = async () => {
  for (let turn = 0; turn < 10; turn += 1)
    await new Promise((resolve) => setTimeout(resolve, 0));
};
const callsTo = (method: string) =>
  nativeCalls.filter((call) => call.method === method);

let stops: (() => void)[] = [];
const start = (billing: SuperwallBilling) => {
  const stop = billing.start();
  stops.push(stop);
  return stop;
};

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  superwallNative.reset();
  useSuperwallStore.setState({
    isConfigured: false,
    isLoading: false,
    listenersInitialized: false,
    configurationError: null,
    user: null,
  });
});
afterEach(async () => {
  stops.forEach((stop) => stop());
  stops = [];
  await settle();
  expect(nativeCalls.filter((call) => !allowedNative.has(call.method))).toEqual(
    [],
  );
  jest.restoreAllMocks();
});

it('configures once with the public key and Superwall-only tracking', async () => {
  expect(superwallOptions.eventTrackingBehavior).toBe('superwallOnly');
  const billing = new SuperwallBilling();
  // React replays effects, before and after configuration finishes.
  billing.start()();
  const first = billing.start();
  await settle();
  first();
  start(billing);
  await settle();

  const configured = callsTo('configure');
  expect(configured).toHaveLength(1);
  expect(configured[0]!.args[0]).toBe(superwallApiKey);
  expect(superwallApiKey).toBe('pk_weeyKXc6nLaH3eMSkyjhB');
  expect(configured[0]!.args[1]).toMatchObject({
    eventTrackingBehavior: 'superwallOnly',
  });
  expect(useSuperwallStore.getState().isConfigured).toBe(true);
  expect(superwallNative.listenerCount()).toBe(3);
});

it('keeps a guest anonymous', async () => {
  const billing = new SuperwallBilling();
  billing.changeOwner(null);
  start(billing);
  await settle();
  billing.changeOwner(null);
  await settle();

  expect(callsTo('identify')).toEqual([]);
  expect(callsTo('reset')).toEqual([]);
  expect(superwallNative.attributes().appUserId).toBeUndefined();
});

it('identifies an account by its owner ID alone once Superwall configures', async () => {
  const release = superwallNative.holdConfigure();
  const billing = new SuperwallBilling();
  start(billing);
  billing.changeOwner(owner);
  await settle();
  expect(callsTo('identify')).toEqual([]);

  release();
  await settle();
  billing.changeOwner(owner);
  await settle();

  expect(callsTo('identify').map((call) => call.args)).toEqual([
    [owner, undefined],
  ]);
  expect(callsTo('reset')).toEqual([]);
  expect(superwallNative.attributes().appUserId).toBe(owner);
});

it('keeps an identified account through a relaunch without calling Superwall again', async () => {
  superwallNative.identifiedAs(owner);
  const billing = new SuperwallBilling();
  billing.changeOwner(owner);
  start(billing);
  await settle();

  expect(callsTo('identify')).toEqual([]);
  expect(callsTo('reset')).toEqual([]);
});

it('resets on logout and when a guest opens a phone Superwall still knows as an account', async () => {
  const billing = new SuperwallBilling();
  billing.changeOwner(owner);
  start(billing);
  await settle();
  billing.changeOwner(null);
  await settle();
  expect(callsTo('reset')).toHaveLength(1);
  expect(superwallNative.attributes().appUserId).toBeUndefined();

  stops.forEach((stop) => stop());
  stops = [];
  superwallNative.reset();
  superwallNative.identifiedAs(other);
  useSuperwallStore.setState({ isConfigured: false, user: null });
  const relaunched = new SuperwallBilling();
  relaunched.changeOwner(null);
  start(relaunched);
  await settle();
  expect(callsTo('reset')).toHaveLength(1);
  expect(callsTo('identify')).toEqual([]);
});

it('follows an account switch made while an identify is running', async () => {
  const billing = new SuperwallBilling();
  start(billing);
  await settle();
  billing.changeOwner(owner);
  billing.changeOwner(other);
  await settle();

  expect(callsTo('identify').map((call) => call.args[0])).toEqual([
    owner,
    other,
  ]);
  expect(superwallNative.attributes().appUserId).toBe(other);
});

// #574: a queued owner switch was lost when the running identify failed.
it('identifies an account switched to while a failing identify runs', async () => {
  const billing = new SuperwallBilling();
  start(billing);
  await settle();
  superwallNative.failNext('identify');
  billing.changeOwner(owner);
  billing.changeOwner(other);
  await settle();

  expect(callsTo('identify').map((call) => call.args[0])).toEqual([
    owner,
    other,
  ]);
  expect(superwallNative.attributes().appUserId).toBe(other);
});

it('swallows a failed identify and retries on the next owner change', async () => {
  const billing = new SuperwallBilling();
  start(billing);
  await settle();
  superwallNative.failNext('identify');
  billing.changeOwner(owner);
  await settle();
  expect(superwallNative.attributes().appUserId).toBeUndefined();

  billing.changeOwner(null);
  billing.changeOwner(owner);
  await settle();
  expect(superwallNative.attributes().appUserId).toBe(owner);
});

it('never sees the sign-in callback link', async () => {
  const callback = 'justgo://auth/callback?code=private-code';
  const initial = jest
    .spyOn(Linking, 'getInitialURL')
    .mockResolvedValue(callback);
  const listen = jest.spyOn(Linking, 'addEventListener');
  const billing = new SuperwallBilling();
  start(billing);
  billing.changeOwner(owner);
  await settle();

  expect(initial).not.toHaveBeenCalled();
  expect(listen).not.toHaveBeenCalled();
  expect(callsTo('handleDeepLink')).toEqual([]);
  expect(JSON.stringify(nativeCalls)).not.toContain('private-code');
});

it('stays off unless billing is on, and always off on web', () => {
  expect(createSuperwallBilling(false)).toBeNull();
  expect(createSuperwallBilling(true)).toBeInstanceOf(SuperwallBilling);
  expect(createWebSuperwallBilling()).toBeNull();
});

const annual = 'com.anthonyyoo.justgo.pro.annual';
const monthly = 'com.anthonyyoo.justgo.pro.monthly';

it('reads localized store products only once Superwall is configured', async () => {
  superwallNative.sells([
    {
      productIdentifier: annual,
      localizedPrice: '59,99 €',
      price: 59.99,
      currencyCode: 'EUR',
      locale: 'de_DE@currency=EUR',
    },
  ]);
  const billing = new SuperwallBilling();
  expect(await billing.products([annual])).toEqual([]);
  expect(callsTo('products')).toEqual([]);

  start(billing);
  await settle();
  expect(await billing.products([annual, monthly])).toEqual([
    {
      productId: annual,
      price: '59,99 €',
      amount: 59.99,
      currency: 'EUR',
      locale: 'de_DE@currency=EUR',
    },
  ]);
  superwallNative.failNext('products');
  expect(await billing.products([annual])).toEqual([]);
});

it('buys a product and names the transaction the App Store recorded for it', async () => {
  const billing = new SuperwallBilling();
  expect(await billing.purchase(annual)).toEqual({ kind: 'failed' });
  expect(callsTo('purchase')).toEqual([]);

  start(billing);
  await settle();
  superwallNative.holds([
    storeSubscription(monthly, { purchaseDate: '2026-11-01T00:00:00Z' }),
  ]);
  const bought = await billing.purchase(annual);
  const recorded = superwallNative
    .subscriptions()
    .find((transaction) => transaction.productId === annual)!;
  expect(bought).toEqual({
    kind: 'purchased',
    transactionId: recorded.transactionId,
  });
  expect(callsTo('purchase').map((call) => call.args)).toEqual([[annual]]);

  for (const type of ['cancelled', 'pending', 'failed'] as const) {
    superwallNative.purchaseAnswers({ type });
    expect(await billing.purchase(annual)).toEqual({ kind: type });
  }
  superwallNative.failNext('purchase');
  expect(await billing.purchase(annual)).toEqual({ kind: 'failed' });
});

it('names no transaction when the history holds none it can send', async () => {
  const billing = new SuperwallBilling();
  start(billing);
  await settle();
  // A revoked, an expired and a malformed transaction are never sent.
  superwallNative.holds([
    storeSubscription(annual, { isRevoked: true }),
    storeSubscription(annual, { isActive: false }),
    storeSubscription(annual, { transactionId: 'not-a-number' }),
  ]);
  superwallNative.purchaseAnswers({ type: 'purchased' });
  superwallNative.failNext('getCustomerInfo');
  expect(await billing.purchase(annual)).toEqual({
    kind: 'purchased',
    transactionId: null,
  });
  expect(await billing.restore()).toEqual({
    kind: 'restored',
    transactionId: superwallNative.subscriptions().at(-1)!.transactionId,
  });
  superwallNative.holds(superwallNative.subscriptions().slice(0, 3));
  expect(await billing.restore()).toEqual({
    kind: 'restored',
    transactionId: null,
  });
});

it('restores only once Superwall is configured, naming the newest active subscription', async () => {
  const billing = new SuperwallBilling();
  expect(await billing.restore()).toEqual({ kind: 'failed' });
  expect(callsTo('restorePurchases')).toEqual([]);

  start(billing);
  await settle();
  const newest = storeSubscription(annual, {
    purchaseDate: '2026-11-20T00:00:00Z',
  });
  superwallNative.holds([
    storeSubscription(monthly, { purchaseDate: '2026-10-01T00:00:00Z' }),
    newest,
    storeSubscription(monthly, { purchaseDate: '2026-11-01T00:00:00Z' }),
  ]);
  expect(await billing.restore()).toEqual({
    kind: 'restored',
    transactionId: newest.transactionId,
  });
  superwallNative.restoreFails();
  expect(await billing.restore()).toEqual({ kind: 'failed' });
  superwallNative.failNext('restorePurchases');
  expect(await billing.restore()).toEqual({ kind: 'failed' });
});
