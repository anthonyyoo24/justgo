import {
  SuperwallExpoModule,
  useSuperwallStore,
  type PartialSuperwallOptions,
  type SuperwallExpoModuleEvents,
  type UserAttributes,
} from 'expo-superwall';

// The public iOS key ships in every build. It names JustGO's Superwall app 60560.
export const superwallApiKey = 'pk_weeyKXc6nLaH3eMSkyjhB';

// Superwall sends only the events it needs to serve paywalls and record
// purchases. It drops user attributes, placement fires and custom tracking.
// The default, `all`, sends events at startup, so the option is always passed.
export const superwallOptions = {
  eventTrackingBehavior: 'superwallOnly',
} as const satisfies PartialSuperwallOptions;

type Store = typeof useSuperwallStore;

type PaywallEventName = 'onPaywallDismiss' | 'onPaywallSkip' | 'onPaywallError';
/** The paywall events `present()` reads, from the native module or a test double. */
export interface PaywallEvents {
  addListener<K extends PaywallEventName>(
    name: K,
    listener: SuperwallExpoModuleEvents[K],
  ): { remove(): void };
}
/**
 * What a paywall presentation ended with. A purchase, restore or existing
 * subscription carries the App Store transaction the API must verify, or null
 * when the phone could not find one yet. Nothing here grants access.
 */
type PaidOutcome = {
  kind: 'purchased' | 'restored' | 'subscribed';
  transactionId: string | null;
};
export type PaywallOutcome =
  PaidOutcome | { kind: 'declined' } | { kind: 'failed' };
export type PaywallParams = Record<string, string>;

// A placement whose presentation finished without any handler event fails
// after this grace, so a misconfigured placement never leaves a swipe waiting.
const unansweredPresentationMs = 2_000;
let presentations = 0;

/** A product as the App Store prices it for this phone. */
export type StoreProduct = {
  productId: string;
  /** The localized price per period, such as `$59.99`. */
  price: string;
  /** The same price as a number in its currency, for comparing plans. */
  amount: number;
  currency: string | null;
  locale: string;
};
export type PurchaseOutcome =
  | { kind: 'purchased'; transactionId: string | null }
  | { kind: 'pending' | 'cancelled' | 'failed' };
export type RestoreOutcome =
  { kind: 'restored'; transactionId: string | null } | { kind: 'failed' };

/** What the app asks of the App Store. Only the API's answer grants access. */
export interface StoreBilling {
  start(): () => void;
  changeOwner(owner: string | null): void;
  products(productIds: readonly string[]): Promise<StoreProduct[]>;
  purchase(productId: string): Promise<PurchaseOutcome>;
  restore(): Promise<RestoreOutcome>;
  /** Shows a placement's paywall. Only the API's verification of its transaction unlocks anything. */
  present(placement: string, params?: PaywallParams): Promise<PaywallOutcome>;
}

const identifiedUser = (user: UserAttributes | null | undefined) =>
  typeof user?.appUserId === 'string' && user.appUserId !== ''
    ? user.appUserId
    : null;

/**
 * Keeps Superwall's user equal to the JustGO account that owns the phone.
 * A signed-in account, or a guest's server account, is identified by its
 * account ID and nothing else, so Apple's appAccountToken names the buyer. A
 * guest with no server account yet stays anonymous, and leaving an account
 * resets Superwall to a new anonymous user.
 *
 * This never mounts `SuperwallProvider`. That provider forwards every link the
 * app opens to Superwall, including the `justgo://auth/callback` sign-in link.
 */
export class SuperwallBilling implements StoreBilling {
  private owner: string | null = null;
  private running = false;
  private again = false;

  constructor(
    private readonly store: Store = useSuperwallStore,
    private readonly events: PaywallEvents = SuperwallExpoModule,
  ) {}

  start() {
    const stopListeners = this.store.getState()._initListeners();
    const unsubscribe = this.store.subscribe((state, previous) => {
      if (state.isConfigured && !previous.isConfigured) void this.reconcile();
    });
    const { isConfigured, isLoading, configure } = this.store.getState();
    // React can restart effects, and native Superwall configures once.
    if (!isConfigured && !isLoading)
      void configure(superwallApiKey, superwallOptions);
    else void this.reconcile();
    return () => {
      unsubscribe();
      stopListeners();
    };
  }

  changeOwner(owner: string | null) {
    if (this.owner === owner) return;
    this.owner = owner;
    void this.reconcile();
  }

  /** The App Store's answer for these products, or none while Superwall is not configured or the store cannot say. */
  async products(productIds: readonly string[]): Promise<StoreProduct[]> {
    const state = this.store.getState();
    if (!state.isConfigured) return [];
    try {
      return (await state.products([...productIds])).map((product) => ({
        productId: product.productIdentifier,
        price: product.localizedPrice,
        amount: product.price,
        currency: product.currencyCode ?? null,
        locale: product.locale,
      }));
    } catch {
      return [];
    }
  }

  /**
   * Buys one product through StoreKit. A purchase names its App Store
   * transaction for the API to verify, or null when the store has not
   * listed it yet. Nothing here grants access.
   */
  async purchase(productId: string): Promise<PurchaseOutcome> {
    const state = this.store.getState();
    if (!state.isConfigured) return { kind: 'failed' };
    let result;
    try {
      result = await state.purchase(productId);
    } catch {
      return { kind: 'failed' };
    }
    switch (result.type) {
      case 'purchased':
        return {
          kind: 'purchased',
          transactionId: await this.activeTransaction(productId, true),
        };
      case 'pending':
      case 'cancelled':
      case 'failed':
        return { kind: result.type };
    }
  }

  /** Asks the App Store to restore this Apple account's purchases, and names the newest active subscription it holds. */
  async restore(): Promise<RestoreOutcome> {
    const state = this.store.getState();
    if (!state.isConfigured) return { kind: 'failed' };
    try {
      if ((await state.restorePurchases()).result !== 'restored')
        return { kind: 'failed' };
    } catch {
      return { kind: 'failed' };
    }
    return { kind: 'restored', transactionId: await this.activeTransaction() };
  }

  /**
   * The newest active App Store subscription transaction with a numeric ID,
   * or null when the store lists none or cannot say. With `productId` it
   * prefers that product, and with `only` it takes no other.
   */
  private async activeTransaction(productId?: string, only = false) {
    try {
      const info = await this.store.getState().getCustomerInfo();
      const active = (info?.subscriptions ?? [])
        .filter(
          (transaction) =>
            transaction.isActive &&
            !transaction.isRevoked &&
            // The API takes App Store transaction IDs, which are decimal.
            /^[0-9]{1,32}$/.test(transaction.transactionId) &&
            (!only || !productId || transaction.productId === productId),
        )
        .sort(
          (a, b) =>
            (Date.parse(b.purchaseDate) || 0) -
            (Date.parse(a.purchaseDate) || 0),
        );
      return (
        (
          active.find((transaction) => transaction.productId === productId) ??
          active[0] ??
          null
        )?.transactionId ?? null
      );
    } catch {
      return null;
    }
  }

  private async reconcile() {
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = true;
    try {
      do {
        this.again = false;
        const state = this.store.getState();
        if (!state.isConfigured) return;
        const owner = this.owner;
        if (owner === identifiedUser(state.user)) continue;
        try {
          if (owner) await state.identify(owner);
          else await state.reset();
        } catch {
          // Billing never blocks the app. An owner change queued during this
          // pass still runs, and otherwise the next change or launch retries.
        }
      } while (this.again);
    } finally {
      this.running = false;
    }
  }

  /**
   * Shows the placement's paywall and resolves with how it ended. Superwall's
   * feature callback is ignored, so only the API's verification of the
   * returned transaction can unlock anything. A skipped paywall, as for a
   * phone that already holds a subscription, returns that subscription's
   * transaction, so a purchase interrupted before verification is never sold
   * twice.
   */
  present(placement: string, params?: PaywallParams): Promise<PaywallOutcome> {
    const handlerId = `justgo-paywall-${++presentations}`;
    return new Promise<PaywallOutcome>((resolve) => {
      let done = false;
      let grace: ReturnType<typeof setTimeout> | undefined;
      const subscriptions: { remove(): void }[] = [];
      const finish = (outcome: PaywallOutcome | Promise<PaywallOutcome>) => {
        if (done) return;
        done = true;
        clearTimeout(grace);
        for (const subscription of subscriptions) subscription.remove();
        resolve(outcome);
      };
      subscriptions.push(
        this.events.addListener('onPaywallDismiss', (event) => {
          if (event.handlerId !== handlerId) return;
          const { result } = event;
          switch (result.type) {
            case 'purchased':
              finish(this.paidOutcome('purchased', result.productId));
              break;
            case 'restored':
              finish(this.paidOutcome('restored'));
              break;
            case 'declined':
              finish({ kind: 'declined' });
              break;
          }
        }),
        this.events.addListener('onPaywallSkip', (event) => {
          if (event.handlerId !== handlerId) return;
          finish(
            event.skippedReason.type === 'PlacementNotFound'
              ? { kind: 'failed' }
              : this.paidOutcome('subscribed').then((outcome) =>
                  outcome.transactionId ? outcome : { kind: 'failed' },
                ),
          );
        }),
        this.events.addListener('onPaywallError', (event) => {
          if (event.handlerId === handlerId) finish({ kind: 'failed' });
        }),
      );
      this.store
        .getState()
        .registerPlacement(placement, params, handlerId)
        .then(
          () => {
            if (!done)
              grace = setTimeout(
                () => finish({ kind: 'failed' }),
                unansweredPresentationMs,
              );
          },
          () => finish({ kind: 'failed' }),
        );
    });
  }

  private async paidOutcome(
    kind: 'purchased' | 'restored' | 'subscribed',
    productId?: string,
  ): Promise<PaidOutcome> {
    return { kind, transactionId: await this.activeTransaction(productId) };
  }
}

export function createSuperwallBilling(enabled: boolean): StoreBilling | null {
  return enabled ? new SuperwallBilling() : null;
}
