import type { JournalStorage } from '../../data/activity/model';
import type {
  LocalNotifications,
  ReminderPermission,
} from './local-notifications.types';

export const reminderSlots = ['morning', 'midday', 'evening'] as const;
export type ReminderSlot = (typeof reminderSlots)[number];
/** A local time of day, 0–23 and 0–59. */
export type ReminderTime = { hour: number; minute: number };
export type DailyReminderTimes = Record<
  ReminderSlot,
  { on: boolean; time: ReminderTime }
>;
/** `unavailable` on web, where JustGO schedules nothing. */
export type DailyReminderPermission = ReminderPermission | 'unavailable';

export type DailyRemindersSnapshot = {
  /** The saved choice has been read. */
  loaded: boolean;
  /** Someone saved a choice on this phone. */
  chosen: boolean;
  /** The saved choice, or every reminder off before anyone saves. */
  times: DailyReminderTimes;
  /** Null until iOS answers. */
  permission: DailyReminderPermission | null;
  saving: boolean;
  /** What last failed, cleared by the next success. */
  error: 'load' | 'save' | 'schedule' | null;
};

/** The choice the onboarding screen starts from: Morning and Evening on. */
export const suggestedDailyReminders: DailyReminderTimes = {
  morning: { on: true, time: { hour: 8, minute: 0 } },
  midday: { on: false, time: { hour: 12, minute: 30 } },
  evening: { on: true, time: { hour: 19, minute: 0 } },
};

/** What Settings shows before anyone saves: the same times, all off. */
export const unsetDailyReminders: DailyReminderTimes = {
  morning: { ...suggestedDailyReminders.morning, on: false },
  midday: { ...suggestedDailyReminders.midday, on: false },
  evening: { ...suggestedDailyReminders.evening, on: false },
};

export const dailyReminderTitle = 'Today’s challenge is ready';
export const dailyReminderBody = 'You’ve got this.';
const idPrefix = 'justgo.daily-reminder.';
export const dailyReminderId = (slot: ReminderSlot) => `${idPrefix}${slot}`;
// The phone's choice, not the account's, so it has no owner in its key and
// survives sign-in, sign-out and delete-all.
export const dailyRemindersKey = 'justgo:v1:notifications:daily-reminders';

function isTime(value: unknown): value is ReminderTime {
  if (typeof value !== 'object' || value === null) return false;
  const { hour, minute } = value as Record<string, unknown>;
  return (
    Number.isInteger(hour) &&
    Number.isInteger(minute) &&
    (hour as number) >= 0 &&
    (hour as number) <= 23 &&
    (minute as number) >= 0 &&
    (minute as number) <= 59
  );
}

/** Reads a saved choice, or null when it is missing or not one. */
export function parseDailyReminders(
  saved: string | null,
): DailyReminderTimes | null {
  if (saved === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(saved);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  const times = {} as DailyReminderTimes;
  for (const slot of reminderSlots) {
    const entry = record[slot];
    if (typeof entry !== 'object' || entry === null) return null;
    const { on, time } = entry as Record<string, unknown>;
    if (typeof on !== 'boolean' || !isTime(time)) return null;
    times[slot] = { on, time: { hour: time.hour, minute: time.minute } };
  }
  return times;
}

const initial = (
  notifications: LocalNotifications | null,
): DailyRemindersSnapshot => ({
  loaded: false,
  chosen: false,
  times: unsetDailyReminders,
  permission: notifications ? null : 'unavailable',
  saving: false,
  error: null,
});

const allowed = (permission: DailyReminderPermission | null) =>
  permission === 'granted' || permission === 'provisional';

/**
 * Keeps the phone's daily challenge reminders: one repeating local
 * notification for each slot that is on. iOS repeats a daily trigger in the
 * phone's own time zone, so nothing here reads a clock. It touches only its
 * own `justgo.daily-reminder.*` requests, never the trial reminder.
 */
export class DailyReminders {
  private snapshot: DailyRemindersSnapshot;
  private readonly listeners = new Set<() => void>();
  private queue: Promise<unknown> = Promise.resolve();
  private started = false;
  constructor(
    private readonly options: {
      /** Null on web. The choice still saves, and nothing is scheduled. */
      notifications: LocalNotifications | null;
      storage: Pick<JournalStorage, 'getItem' | 'setItem'>;
    },
  ) {
    this.snapshot = initial(options.notifications);
  }
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private publish(change: Partial<DailyRemindersSnapshot>) {
    this.snapshot = { ...this.snapshot, ...change };
    for (const listener of [...this.listeners]) listener();
  }
  /** Loads the saved choice and keeps the schedule until the returned function runs. */
  start() {
    this.started = true;
    void this.refresh();
    return () => {
      this.started = false;
    };
  }
  /** Re-reads iOS permission, which can change in iOS Settings, and reconciles. */
  refresh(): Promise<void> {
    return this.serial(async () => {
      if (!this.started) return;
      if (!this.snapshot.loaded) {
        let saved: string | null;
        try {
          saved = await this.options.storage.getItem(dailyRemindersKey);
        } catch {
          // Leave the schedule alone: an unread choice is not an empty one.
          this.publish({ error: 'load' });
          return;
        }
        const times = parseDailyReminders(saved);
        this.publish({
          loaded: true,
          chosen: times !== null,
          times: times ?? unsetDailyReminders,
          error: null,
        });
      }
      await this.readPermission();
      await this.apply();
    }).catch(() => {});
  }
  /**
   * Saves the choice, shows the iOS prompt when a reminder is on and iOS has
   * not asked yet, and schedules what is allowed. Resolves with the permission.
   */
  save(times: DailyReminderTimes): Promise<DailyReminderPermission | null> {
    return this.serial(async () => {
      const valid = parseDailyReminders(JSON.stringify(times));
      if (!valid) throw new Error('Invalid reminder times');
      this.publish({ saving: true });
      try {
        try {
          await this.options.storage.setItem(
            dailyRemindersKey,
            JSON.stringify(valid),
          );
        } catch (error) {
          this.publish({ error: 'save' });
          throw error;
        }
        this.publish({ loaded: true, chosen: true, times: valid, error: null });
        await this.readPermission();
        const { notifications } = this.options;
        if (
          notifications &&
          this.snapshot.permission === 'undetermined' &&
          reminderSlots.some((slot) => valid[slot].on)
        ) {
          const permission = await notifications
            .requestPermission()
            .catch(() => this.snapshot.permission);
          this.publish({ permission });
        }
        await this.apply();
        return this.snapshot.permission;
      } finally {
        this.publish({ saving: false });
      }
    });
  }
  private serial<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work);
    this.queue = next.catch(() => {});
    return next;
  }
  private async readPermission() {
    const { notifications } = this.options;
    if (!notifications) return;
    const permission = await notifications
      .permission()
      .catch(() => this.snapshot.permission);
    if (permission !== this.snapshot.permission) this.publish({ permission });
  }
  private async apply() {
    const { notifications } = this.options;
    if (!notifications || !this.snapshot.loaded) return;
    try {
      const { times, permission } = this.snapshot;
      const wanted = new Map(
        allowed(permission)
          ? reminderSlots
              .filter((slot) => times[slot].on)
              .map((slot) => [dailyReminderId(slot), { slot, ...times[slot] }])
          : [],
      );
      const existing = (await notifications.scheduled()).filter((request) =>
        request.id.startsWith(idPrefix),
      );
      const kept = new Set<string>();
      for (const request of existing) {
        const want = wanted.get(request.id);
        if (
          want &&
          request.data.hour === want.time.hour &&
          request.data.minute === want.time.minute
        )
          kept.add(request.id);
        else await notifications.cancel(request.id);
      }
      for (const [id, want] of wanted) {
        if (kept.has(id)) continue;
        await notifications.scheduleDaily({
          id,
          title: dailyReminderTitle,
          body: dailyReminderBody,
          hour: want.time.hour,
          minute: want.time.minute,
          data: {
            kind: 'daily-reminder',
            slot: want.slot,
            hour: want.time.hour,
            minute: want.time.minute,
          },
        });
      }
      if (this.snapshot.error === 'schedule') this.publish({ error: null });
    } catch (error) {
      this.publish({ error: 'schedule' });
      throw error;
    }
  }
}
