import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BottomSheet } from '../../components/sheets/BottomSheet';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ScaledText as Text } from '../../components/typography/ScaledText';
import { useTheme } from '../../platform/appearance/appearance';
import { fontFamilies, spacing } from '../../theme/tokens';
import type {
  ReminderSlot,
  ReminderTime,
} from '../../app-support/notifications/daily-reminders';
import { ReminderTimeWheel } from './ReminderTimeWheel';
import { slotLabels } from './reminder-time';

/**
 * The time sheet (board JG-OB-navy-14t2b): the wheel, then Save and Cancel.
 * Save hands back the new time; Cancel and every other close keep the old one.
 */
export function ReminderTimeSheet({
  slot,
  time,
  onSave,
  onClose,
}: {
  slot: ReminderSlot;
  time: ReminderTime;
  onSave: (time: ReminderTime) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [draft, setDraft] = useState(time);
  return (
    <BottomSheet
      title={`${slotLabels[slot]} reminder`}
      accessibilityLabel="Reminder time"
      onClose={onClose}
    >
      {({ close }) => (
        <View style={styles.body}>
          <ReminderTimeWheel time={draft} onChange={setDraft} />
          <View style={styles.actions}>
            <PrimaryButton
              label="Save"
              onPress={() => {
                onSave(draft);
                close();
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              onPress={close}
              style={({ pressed }) => [
                styles.cancel,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[styles.cancelText, { color: colors.reminderRow.time }]}
              >
                Cancel
              </Text>
            </Pressable>
          </View>
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 24, paddingTop: spacing.sm, gap: spacing.lg },
  actions: { gap: spacing.xs },
  cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.65 },
  cancelText: {
    fontFamily: fontFamilies.semibold,
    fontSize: 16,
    fontWeight: '600',
  },
});
