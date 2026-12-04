import { useMemo, useSyncExternalStore } from 'react';
import { useRuntime } from '../providers/AppProvider';
import type {
  DailyReminderPermission,
  DailyReminderTimes,
  DailyRemindersSnapshot,
} from './daily-reminders';

const none = () => null;
const noSubscription = () => () => {};

export type DailyRemindersState = DailyRemindersSnapshot & {
  /** Saves the phone's choice and resolves with the notification permission. */
  save(times: DailyReminderTimes): Promise<DailyReminderPermission | null>;
};

/** The phone's daily challenge reminders, or null while onboarding is off. */
export function useDailyReminders(): DailyRemindersState | null {
  const { dailyReminders } = useRuntime();
  const snapshot = useSyncExternalStore(
    dailyReminders?.subscribe ?? noSubscription,
    dailyReminders?.getSnapshot ?? none,
    dailyReminders?.getSnapshot ?? none,
  );
  return useMemo(
    () =>
      dailyReminders && snapshot
        ? { ...snapshot, save: (times) => dailyReminders.save(times) }
        : null,
    [dailyReminders, snapshot],
  );
}
