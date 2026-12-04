import { SettingsActionRow } from '../../components/settings/SettingsRows';
import { useDailyReminders } from '../../app-support/notifications/useDailyReminders';

/** The Preferences row that opens Reminders, shown only with onboarding on. */
export function SettingsRemindersRow() {
  const reminders = useDailyReminders();
  if (!reminders) return null;
  return (
    <SettingsActionRow
      icon="reminders"
      label="Reminders"
      href="/reminders"
      chevron
    />
  );
}
