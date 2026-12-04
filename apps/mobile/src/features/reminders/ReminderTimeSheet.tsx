import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BottomSheet } from '../../components/sheets/BottomSheet';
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Save"
              onPress={() => {
                onSave(draft);
                close();
              }}
              style={({ pressed }) => [
                styles.save,
                {
                  backgroundColor: colors.primary,
                  boxShadow: `0px 4px 0px ${colors.primaryLip}`,
                },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.saveText, { color: colors.onPrimary }]}>
                Save
              </Text>
            </Pressable>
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

// Board 14t2b: the sheet's own 24 point inset frames the wheel and its band.
// Save reaches 6 points further, to 18 from each edge, as a 52 point button
// with a 14 point radius and a 17 point label. Cancel is a faded 15 point
// label 12 points below it (a 44 point target, so 4 points of the gap are its
// own).
const styles = StyleSheet.create({
  body: { paddingTop: spacing.sm, gap: spacing.lg },
  actions: { gap: spacing.sm, marginHorizontal: -6 },
  save: {
    minHeight: 52,
    borderRadius: 14,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: {
    fontFamily: fontFamilies.semibold,
    fontSize: 17,
    lineHeight: 21,
    fontWeight: '600',
    textAlign: 'center',
  },
  cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.65 },
  cancelText: {
    fontFamily: fontFamilies.semibold,
    fontSize: 15,
    fontWeight: '600',
    opacity: 0.72,
  },
});
