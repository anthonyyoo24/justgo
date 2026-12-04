import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { SettingsPage } from '../../components/settings/SettingsPage';
import {
  SettingsActionRow,
  SettingsGroup,
} from '../../components/settings/SettingsRows';
import { ScaledText as Text } from '../../components/typography/ScaledText';
import { useTheme } from '../../platform/appearance/appearance';
import { fontFamilies, spacing } from '../../theme/tokens';
import type {
  DailyReminderTimes,
  ReminderSlot,
} from '../../app-support/notifications/daily-reminders';
import type { DailyRemindersState } from '../../app-support/notifications/useDailyReminders';
import { ReminderTimeRows } from './ReminderTimeRows';
import { ReminderTimeSheet } from './ReminderTimeSheet';

const errors = {
  load: 'Couldn’t read your reminders. Try again.',
  save: 'Couldn’t save your reminders. Try again.',
  schedule: 'Couldn’t set your reminders. Try again.',
} as const;

/** Settings › Reminders: the phone's daily challenge reminders. */
export function RemindersScreen({
  reminders,
}: {
  reminders: DailyRemindersState;
}) {
  const { colors } = useTheme();
  const [editing, setEditing] = useState<ReminderSlot | null>(null);
  const { times, permission, loaded, saving, error } = reminders;
  const save = (next: DailyReminderTimes) => {
    // A failure shows below the rows from the snapshot.
    reminders.save(next).catch(() => {});
  };
  const muted = { color: colors.settings.footnote };
  return (
    <SettingsPage title="Reminders" backHref="/settings">
      <Text style={[styles.intro, muted]}>
        A daily nudge when today’s challenge is ready.
      </Text>
      <ReminderTimeRows
        times={times}
        disabled={!loaded || saving}
        onToggle={(slot, on) => {
          save({ ...times, [slot]: { ...times[slot], on } });
        }}
        onEditTime={setEditing}
      />
      {permission === 'unavailable' && (
        <Text style={[styles.note, muted]}>
          Reminders are available in the iPhone app.
        </Text>
      )}
      {permission === 'denied' && (
        <View style={styles.denied}>
          <Text style={[styles.note, muted]}>
            Notifications for JustGO are off in iOS Settings, so these reminders
            can’t arrive.
          </Text>
          <SettingsGroup>
            <SettingsActionRow
              icon="reminders"
              label="Open iOS Settings"
              trailing="external"
              onPress={() => {
                Linking.openSettings().catch(() => {});
              }}
            />
          </SettingsGroup>
        </View>
      )}
      {error && (
        <Text
          accessibilityRole="alert"
          style={[styles.note, { color: colors.errorText }]}
        >
          {errors[error]}
        </Text>
      )}
      {editing && (
        <ReminderTimeSheet
          slot={editing}
          time={times[editing].time}
          onSave={(time) => {
            // Choosing a time turns its reminder on, as the iOS Clock does.
            save({ ...times, [editing]: { on: true, time } });
          }}
          onClose={() => {
            setEditing(null);
          }}
        />
      )}
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  intro: {
    fontFamily: fontFamilies.medium,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    marginBottom: spacing.lg,
  },
  note: {
    fontFamily: fontFamilies.medium,
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '500',
    marginTop: spacing.md,
  },
  denied: { gap: spacing.sm },
});
