import type { AccessResponse } from '@justgo/contracts';
import type { JournalStorage } from '../../data/activity/model';
import type {
  LocalNotifications,
  ReminderPermission,
} from './local-notifications.types';

/** The annual plan, the only one with a free trial. */
export const annualProductId = 'com.anthonyyoo.justgo.pro.annual';
export const reminderId = 'justgo.trial-reminder';
const day = 24 * 60 * 60_000;
const leadTime = 2 * day;
// One question per installation, like the iOS prompt it leads to.
const askedKey = 'justgo:v1:notifications:trial-reminder-asked';

export const reminderTitle = 'Your free trial ends in 2 days';
export const reminderBody =
  'Your JustGO free trial ends in 2 days. You can cancel in Settings before then.';

/** The current access owner and its saved answer, or null while either is still loading. */
export type ReminderSource = {
  current(): { owner: string | null; answer: AccessResponse | null } | null;
  subscribe(listener: () => void): () => void;
};

export type TrialReminderSnapshot = {
  /** Null until iOS answers. */
  permission: ReminderPermission | null;
  /** When the active annual trial ends, while it renews. */
  trialEndsAt: number | null;
  /** When the scheduled reminder fires, or null with none scheduled. */
  remindAt: number | null;
  /** Show the explanation before the iOS prompt. */
  explain: boolean;
};

/** The trial a reminder is for: an annual trial that renews and still has time left. */
export function renewingTrialEnd(
  answer: AccessResponse | null,
  now: number,
): number | null {
  if (
    answer?.status !== 'verified' ||
    answer.source !== 'subscription' ||
    answer.productId !== annualProductId ||
    answer.trial !== true ||
    // Absent until Apple's renewal answer reaches the server.
    answer.autoRenew === false
  )
    return null;
  const endsAt = Date.parse(answer.expiresAt);
  return endsAt > now ? endsAt : null;
}

const idle: TrialReminderSnapshot = {
  permission: null,
  trialEndsAt: null,
  remindAt: null,
  explain: false,
};

/**
 * Keeps one local reminder two days before an annual free trial ends, from
 * the saved access answer. It reschedules when the trial's end moves, and
 * cancels when the trial ends, the plan changes, renewal turns off, or the
 * owner signs out or switches. The reminder carries its owner and time, so a
 * relaunch that finds the same one leaves it alone.
 */
export class TrialReminder {
  private snapshot = idle;
  private permission: ReminderPermission | null = null;
  private asked: boolean | null = null;
  private readonly listeners = new Set<() => void>();
  private queue: Promise<void> = Promise.resolve();
  private started = false;
  constructor(
    private readonly options: {
      source: ReminderSource;
      notifications: LocalNotifications;
      storage: Pick<JournalStorage, 'getItem' | 'setItem'>;
      now?: () => number;
    },
  ) {}
  private now() {
    return (this.options.now ?? Date.now)();
  }
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private publish(next: TrialReminderSnapshot) {
    const current = this.snapshot;
    if (
      current.permission === next.permission &&
      current.trialEndsAt === next.trialEndsAt &&
      current.remindAt === next.remindAt &&
      current.explain === next.explain
    )
      return;
    this.snapshot = next;
    for (const listener of [...this.listeners]) listener();
  }
  /** Follows the access answer until the returned function runs. */
  start() {
    this.started = true;
    const unsubscribe = this.options.source.subscribe(() => {
      void this.reconcile();
    });
    void this.refresh();
    return () => {
      this.started = false;
      unsubscribe();
    };
  }
  /** Re-reads iOS permission, which can change in iOS Settings, and reconciles. */
  refresh() {
    return this.serial(async () => {
      if (this.asked === null)
        this.asked =
          (await this.options.storage.getItem(askedKey).catch(() => null)) ===
          'true';
      this.permission = await this.options.notifications
        .permission()
        .catch(() => this.permission);
      await this.apply();
    });
  }
  reconcile() {
    return this.serial(() => this.apply());
  }
  /** Records the one question, then shows the iOS prompt. */
  requestPermission() {
    return this.serial(async () => {
      await this.markAsked();
      this.permission = await this.options.notifications
        .requestPermission()
        .catch(() => this.permission);
      await this.apply();
    });
  }
  /** "Not now" on the explanation. JustGO does not ask again. */
  dismiss() {
    return this.serial(async () => {
      await this.markAsked();
      await this.apply();
    });
  }
  private async markAsked() {
    this.asked = true;
    await this.options.storage.setItem(askedKey, 'true').catch(() => {});
  }
  private serial(work: () => Promise<void>) {
    const next = this.queue.then(work).catch(() => {});
    this.queue = next;
    return next;
  }
  private async apply() {
    if (!this.started || this.permission === null || this.asked === null)
      return;
    const current = this.options.source.current();
    // Keep what is scheduled until the owner and its answer have loaded.
    if (!current) return;
    const now = this.now();
    const trialEndsAt = current.owner
      ? renewingTrialEnd(current.answer, now)
      : null;
    const remindAt =
      trialEndsAt !== null && trialEndsAt - leadTime > now
        ? trialEndsAt - leadTime
        : null;
    const allowed =
      this.permission === 'granted' || this.permission === 'provisional';
    const wanted =
      current.owner && remindAt !== null && allowed
        ? { owner: current.owner, remindAt }
        : null;
    const { notifications } = this.options;
    const existing = (await notifications.scheduled()).find(
      (request) => request.id === reminderId,
    );
    // The same owner with no saved answer yet keeps its reminder, so a launch
    // that reads access before its answer does not cancel and reschedule it.
    const pending = existing?.data.remindAt;
    if (
      typeof pending === 'number' &&
      allowed &&
      current.owner &&
      current.answer === null &&
      existing?.data.owner === current.owner
    ) {
      this.publish({
        permission: this.permission,
        trialEndsAt: pending + leadTime,
        remindAt: pending,
        explain: false,
      });
      return;
    }
    const kept =
      !!existing &&
      !!wanted &&
      existing.data.owner === wanted.owner &&
      existing.data.remindAt === wanted.remindAt;
    if (!kept) {
      if (existing) await notifications.cancel(reminderId);
      if (wanted)
        await notifications.schedule({
          id: reminderId,
          title: reminderTitle,
          body: reminderBody,
          date: wanted.remindAt,
          data: {
            kind: 'trial-reminder',
            owner: wanted.owner,
            remindAt: wanted.remindAt,
          },
        });
    }
    this.publish({
      permission: this.permission,
      trialEndsAt,
      remindAt: wanted?.remindAt ?? null,
      explain:
        remindAt !== null && this.permission === 'undetermined' && !this.asked,
    });
  }
}
