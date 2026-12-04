import { z } from 'zod';
import type { JournalStorage } from '../../data/activity/model';
import type { PaidAccess, PurchaseVerification } from '../access/paid-access';
import type { PaywallOutcome, PaywallParams } from './superwall';

export type PaywallPlacement = 'start_challenge' | 'onboarding_complete';
export type UnlockResult = 'unlocked' | 'locked';

/** The one place each paywall end state gets its words. Null shows nothing. */
export const paywallMessages = {
  verifying: 'Confirming your purchase…',
  cancelled: null,
  failed: 'Couldn’t complete the purchase. Please try again.',
  refused:
    'The App Store didn’t confirm this purchase, so nothing was unlocked.',
  conflict: 'This subscription belongs to another JustGO account.',
  unavailable:
    'Your purchase is saved. JustGO will confirm it once it can reach the server.',
  missingTransaction:
    'Couldn’t confirm your purchase yet. Please try again in a moment.',
  offline: 'Connect to the internet to continue.',
} as const;

const verificationMessages: Record<
  Exclude<PurchaseVerification, 'verified'>,
  string
> = {
  unpaid: paywallMessages.refused,
  refused: paywallMessages.refused,
  conflict: paywallMessages.conflict,
  failed: paywallMessages.unavailable,
};

const pendingSchema = z
  .object({
    version: z.literal(1),
    owner: z.string(),
    transactionId: z.string().regex(/^[0-9]{1,32}$/),
  })
  .strict();

type Access = Pick<
  PaidAccess,
  | 'ownerId'
  | 'refresh'
  | 'canStart'
  | 'hasAccess'
  | 'verifyPurchase'
  | 'subscribe'
>;

const sixtyDaysMs = 60 * 86_400_000;
/**
 * The onboarding answers the `onboarding_complete` paywall headline reads.
 * They stay on the phone and go only to Superwall as placement parameters.
 * `startDate` is the local `YYYY-MM-DD` day the person starts, and the
 * target is 60 days after it.
 */
export function onboardingPaywallParams({
  goal,
  startDate,
}: {
  goal: string;
  startDate: string;
}): PaywallParams {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || Number.isNaN(start))
    throw new Error('startDate must be YYYY-MM-DD');
  return {
    goal,
    start_date: startDate,
    target_date: new Date(start + sixtyDaysMs).toISOString().slice(0, 10),
  };
}

/**
 * Shows the hard paywall and unlocks only what the API verifies. A purchase,
 * restore or existing subscription is saved as the owner's pending
 * transaction before the API is asked, so a phone killed or offline after
 * paying confirms it later instead of asking to pay again.
 */
export class Paywall {
  private run: Promise<UnlockResult> | null = null;
  private resuming: Promise<void> | null = null;
  private resumeAgain = false;
  private lastOwner: string | null = null;

  constructor(
    private readonly options: {
      present: (
        placement: PaywallPlacement,
        params?: PaywallParams,
      ) => Promise<PaywallOutcome>;
      access: Access;
      storage: JournalStorage;
      notify: (message: string) => void;
    },
  ) {}

  /** Retries a saved purchase now and whenever the access owner changes. */
  start() {
    this.lastOwner = this.options.access.ownerId();
    void this.resume();
    return this.options.access.subscribe(() => {
      const owner = this.options.access.ownerId();
      if (owner === this.lastOwner) return;
      this.lastOwner = owner;
      void this.resume();
    });
  }

  /** Unlocks when access is already verified, or after a verified purchase. Overlapping calls share one run. */
  open(placement: PaywallPlacement, params?: PaywallParams) {
    this.run ??= this.unlock(placement, params).finally(() => {
      this.run = null;
    });
    return this.run;
  }

  /** Quietly retries the current owner's saved purchase. A call during a retry runs once more after it, for an owner that just changed. */
  resume(): Promise<void> {
    if (this.run) return Promise.resolve();
    if (this.resuming) {
      this.resumeAgain = true;
      return this.resuming;
    }
    this.resuming = (async () => {
      try {
        do {
          this.resumeAgain = false;
          await this.retryPending();
        } while (this.resumeAgain);
      } finally {
        this.resuming = null;
      }
    })();
    return this.resuming;
  }

  private async retryPending() {
    const owner = this.options.access.ownerId();
    if (!owner) return;
    const pending = await this.readPending(owner);
    if (pending) await this.confirm(owner, pending);
  }

  private async unlock(
    placement: PaywallPlacement,
    params?: PaywallParams,
  ): Promise<UnlockResult> {
    const { access, notify, present } = this.options;
    await this.resuming;
    await access.refresh();
    if (access.canStart()) return 'unlocked';
    const owner = access.ownerId();
    if (!owner) {
      notify(paywallMessages.offline);
      return 'locked';
    }
    const pending = await this.readPending(owner);
    if (pending) return this.finish(owner, pending);
    const outcome = await present(placement, params);
    switch (outcome.kind) {
      case 'declined':
        return 'locked';
      case 'failed':
        notify(paywallMessages.failed);
        return 'locked';
      case 'purchased':
      case 'restored':
      case 'subscribed':
        if (!outcome.transactionId) {
          notify(paywallMessages.missingTransaction);
          return 'locked';
        }
        await this.savePending(owner, outcome.transactionId);
        return this.finish(owner, outcome.transactionId);
    }
  }

  private async finish(
    owner: string,
    transactionId: string,
  ): Promise<UnlockResult> {
    this.options.notify(paywallMessages.verifying);
    const result = await this.confirm(owner, transactionId);
    if (result === 'verified') return 'unlocked';
    this.options.notify(verificationMessages[result]);
    return 'locked';
  }

  /**
   * Asks the API, and keeps the pending purchase while the API could not
   * answer. A verified purchase whose access check did not land yet counts as
   * not answered, so the next retry asks again.
   */
  private async confirm(
    owner: string,
    transactionId: string,
  ): Promise<PurchaseVerification> {
    const { access } = this.options;
    const answer = await access.verifyPurchase(transactionId, owner);
    const result =
      answer === 'verified' && !access.hasAccess() ? 'failed' : answer;
    if (result !== 'failed') await this.clearPending(owner, transactionId);
    return result;
  }

  private key(owner: string) {
    // Account erasure removes this namespace with the rest of the owner's data.
    return `justgo:v1:${owner}:purchase-pending`;
  }

  private async readPending(owner: string) {
    try {
      const raw = await this.options.storage.getItem(this.key(owner));
      if (raw === null) return null;
      const parsed = pendingSchema.safeParse(JSON.parse(raw));
      return parsed.success && parsed.data.owner === owner
        ? parsed.data.transactionId
        : null;
    } catch {
      return null;
    }
  }

  private async savePending(owner: string, transactionId: string) {
    try {
      await this.options.storage.setItem(
        this.key(owner),
        JSON.stringify({ version: 1, owner, transactionId }),
      );
    } catch {
      // The API is still asked now. Only a later retry needs the saved copy.
    }
  }

  private async clearPending(owner: string, transactionId: string) {
    try {
      if ((await this.readPending(owner)) === transactionId)
        await this.options.storage.removeItem(this.key(owner));
    } catch {
      // A stale pending purchase is retried once more and then cleared.
    }
  }
}
