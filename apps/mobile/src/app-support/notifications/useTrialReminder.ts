import { useSyncExternalStore } from 'react';
import { useRuntime } from '../providers/AppProvider';
import type { TrialReminderSnapshot } from './trial-reminder';

const none = () => null;
const noSubscription = () => () => {};

/** The trial reminder's state, or null without billing or on web. */
export function useTrialReminder(): TrialReminderSnapshot | null {
  const { trialReminder } = useRuntime();
  return useSyncExternalStore(
    trialReminder?.subscribe ?? noSubscription,
    trialReminder?.getSnapshot ?? none,
    trialReminder?.getSnapshot ?? none,
  );
}
