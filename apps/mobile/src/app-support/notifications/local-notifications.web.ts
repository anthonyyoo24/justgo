import type { LocalNotifications } from './local-notifications.types';

export type * from './local-notifications.types';

// Subscriptions and their trial live only in the iOS app, so the web bundle
// loads no notifications module.
export function createLocalNotifications(): LocalNotifications | null {
  return null;
}
