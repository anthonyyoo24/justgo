import {
  useSuperwallStore,
  type CustomerInfo,
  type SubscriptionTransaction,
  type SuperwallExpoModuleEvents,
} from 'expo-superwall';
import { SuperwallBilling, type PaywallEvents } from './superwall';

type Name = 'onPaywallDismiss' | 'onPaywallSkip' | 'onPaywallError';

/** Stands in for the native module's paywall events. */
function fakeEvents() {
  const listeners = new Map<Name, Set<(payload: never) => void>>();
  const events: PaywallEvents = {
    addListener(name, listener) {
      const set = listeners.get(name) ?? new Set();
      set.add(listener as (payload: never) => void);
      listeners.set(name, set);
      return { remove: () => set.delete(listener as (payload: never) => void) };
    },
  };
  const emit = <K extends Name>(
    name: K,
    payload: Parameters<SuperwallExpoModuleEvents[K]>[0],
  ) => {
    for (const listener of [...(listeners.get(name) ?? [])])
      (listener as (value: typeof payload) => void)(payload);
  };
  const count = () =>
    [...listeners.values()].reduce((total, set) => total + set.size, 0);
  return { events, emit, count };
}

const subscription = (
  transactionId: string,
  overrides: Partial<SubscriptionTransaction> = {},
): SubscriptionTransaction => ({
  transactionId,
  productId: 'justgo.annual',
  purchaseDate: '2026-12-04T12:00:00Z',
  willRenew: true,
  isRevoked: false,
  isInGracePeriod: false,
  isInBillingRetryPeriod: false,
  isActive: true,
  store: 'APP_STORE',
  ...overrides,
});
const customer = (subscriptions: SubscriptionTransaction[]): CustomerInfo => ({
  userId: 'owner-a',
  subscriptions,
  nonSubscriptions: [],
  entitlements: [],
});

const original = useSuperwallStore.getState();
let registered: { placement: string; params: unknown; handlerId: unknown }[];
let info: () => Promise<CustomerInfo>;
let registration: () => Promise<void>;

beforeEach(() => {
  registered = [];
  info = async () => customer([]);
  // The paywall stays on screen until an event says how it ended.
  registration = () => new Promise<void>(() => {});
  useSuperwallStore.setState({
    registerPlacement: async (placement, params, handlerId) => {
      registered.push({ placement, params, handlerId });
      return registration();
    },
    getCustomerInfo: () => info(),
  });
});
afterEach(() => {
  jest.useRealTimers();
  useSuperwallStore.setState({
    registerPlacement: original.registerPlacement,
    getCustomerInfo: original.getCustomerInfo,
  });
});

async function present(
  params?: Record<string, string>,
  placement = 'start_challenge',
) {
  const fake = fakeEvents();
  const billing = new SuperwallBilling(useSuperwallStore, fake.events);
  const outcome = billing.present(placement, params);
  await Promise.resolve();
  const handlerId = registered.at(-1)!.handlerId as string;
  return { ...fake, outcome, handlerId };
}

const paywallInfo = {} as never;

describe('SuperwallBilling.present', () => {
  it('registers the placement with its params under its own handler', async () => {
    const { handlerId } = await present(
      { goal: 'confidence', start_date: '2026-12-04' },
      'onboarding_complete',
    );
    expect(registered).toEqual([
      {
        placement: 'onboarding_complete',
        params: { goal: 'confidence', start_date: '2026-12-04' },
        handlerId: expect.stringMatching(/^justgo-paywall-\d+$/),
      },
    ]);
    expect(handlerId).toBeTruthy();
  });

  it('returns the bought product’s newest active numeric transaction', async () => {
    info = async () =>
      customer([
        subscription('2000000000000001', {
          productId: 'justgo.monthly',
          purchaseDate: '2026-12-05T00:00:00Z',
        }),
        subscription('2000000000000002', {
          purchaseDate: '2026-12-01T00:00:00Z',
        }),
        subscription('2000000000000003', {
          purchaseDate: '2026-12-03T00:00:00Z',
        }),
        subscription('2000000000000009', {
          purchaseDate: '2026-12-06T00:00:00Z',
          isActive: false,
        }),
        subscription('not-numeric', { purchaseDate: '2026-12-07T00:00:00Z' }),
      ]);
    const { emit, outcome, handlerId, count } = await present();
    emit('onPaywallDismiss', {
      paywallInfoJson: paywallInfo,
      result: { type: 'purchased', productId: 'justgo.annual' },
      handlerId,
    });
    await expect(outcome).resolves.toEqual({
      kind: 'purchased',
      transactionId: '2000000000000003',
    });
    expect(count()).toBe(0);
  });

  it('ignores events for other handlers', async () => {
    const { emit, outcome, handlerId } = await present();
    emit('onPaywallDismiss', {
      paywallInfoJson: paywallInfo,
      result: { type: 'declined' },
      handlerId: 'someone-else',
    });
    emit('onPaywallError', { errorString: 'other', handlerId: 'other' });
    emit('onPaywallDismiss', {
      paywallInfoJson: paywallInfo,
      result: { type: 'restored' },
      handlerId,
    });
    await expect(outcome).resolves.toEqual({
      kind: 'restored',
      transactionId: null,
    });
  });

  it('maps a decline, an error and a missing placement', async () => {
    const declined = await present();
    declined.emit('onPaywallDismiss', {
      paywallInfoJson: paywallInfo,
      result: { type: 'declined' },
      handlerId: declined.handlerId,
    });
    await expect(declined.outcome).resolves.toEqual({ kind: 'declined' });

    const failed = await present();
    failed.emit('onPaywallError', {
      errorString: 'webview failed',
      handlerId: failed.handlerId,
    });
    await expect(failed.outcome).resolves.toEqual({ kind: 'failed' });

    const missing = await present();
    missing.emit('onPaywallSkip', {
      skippedReason: { type: 'PlacementNotFound' },
      handlerId: missing.handlerId,
    });
    await expect(missing.outcome).resolves.toEqual({ kind: 'failed' });
  });

  it('returns an existing subscription when the paywall is skipped, so a killed purchase resumes', async () => {
    info = async () => customer([subscription('2000000000000004')]);
    const { emit, outcome, handlerId } = await present();
    emit('onPaywallSkip', {
      skippedReason: { type: 'NoAudienceMatch' },
      handlerId,
    });
    await expect(outcome).resolves.toEqual({
      kind: 'subscribed',
      transactionId: '2000000000000004',
    });
  });

  it('fails a skip with no subscription to confirm', async () => {
    const { emit, outcome, handlerId } = await present();
    emit('onPaywallSkip', {
      skippedReason: { type: 'NoAudienceMatch' },
      handlerId,
    });
    await expect(outcome).resolves.toEqual({ kind: 'failed' });
  });

  it('returns no transaction when customer info fails', async () => {
    info = () => Promise.reject(new Error('offline'));
    const { emit, outcome, handlerId } = await present();
    emit('onPaywallDismiss', {
      paywallInfoJson: paywallInfo,
      result: { type: 'purchased', productId: 'justgo.annual' },
      handlerId,
    });
    await expect(outcome).resolves.toEqual({
      kind: 'purchased',
      transactionId: null,
    });
  });

  it('fails when registration fails or finishes with no event', async () => {
    registration = () => Promise.reject(new Error('not configured'));
    const rejected = await present();
    await expect(rejected.outcome).resolves.toEqual({ kind: 'failed' });
    expect(rejected.count()).toBe(0);

    jest.useFakeTimers();
    registration = () => Promise.resolve();
    const silent = await present();
    await Promise.resolve();
    jest.advanceTimersByTime(2_000);
    await expect(silent.outcome).resolves.toEqual({ kind: 'failed' });
  });
});
