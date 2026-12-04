import { Redirect } from 'expo-router';
import { useDailyReminders } from '../app-support/notifications/useDailyReminders';
import { RemindersScreen } from '../features/reminders/RemindersScreen';

export default function RemindersRoute() {
  const reminders = useDailyReminders();
  // Reminders ship with onboarding. Without it, Settings has no such row.
  if (!reminders) return <Redirect href="/settings" />;
  return <RemindersScreen reminders={reminders} />;
}
