import type { LocalNotifications } from './local-notifications.types';

export type * from './local-notifications.types';

// Subscriptions, their trial and daily reminders live only in the iOS app, so
// the web bundle loads no notifications module.
export function createLocalNotifications(): LocalNotifications | null {
  return null;
}
