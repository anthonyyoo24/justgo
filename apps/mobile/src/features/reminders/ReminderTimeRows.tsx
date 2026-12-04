import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { ScaledText as Text } from '../../components/typography/ScaledText';
import { webSwitchProps } from '../../components/settings/switch-props';
import { useTheme } from '../../platform/appearance/appearance';
import { fontFamilies } from '../../theme/tokens';
import {
  reminderSlots,
  type DailyReminderTimes,
  type ReminderSlot,
} from '../../app-support/notifications/daily-reminders';
import { formatReminderTime, slotLabels } from './reminder-time';

// The board's slot marks: a sunrise, a sun and a moon on a 24pt grid.
const slotPaths: Record<ReminderSlot, readonly string[]> = {
  morning: [
    'M3 17h18',
    'M7 17a5 5 0 0110 0',
    'M12 7v3M5.6 10.6l1.8 1.4M18.4 10.6l-1.8 1.4',
  ],
  midday: [
    'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4',
  ],
  evening: ['M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z'],
};

function SlotIcon({ slot, color }: { slot: ReminderSlot; color: string }) {
  return (
    <View style={[styles.chip, { backgroundColor: `${color}2E` }]}>
      <Svg width={17} height={17} viewBox="0 0 24 24" aria-hidden>
        {slot === 'midday' && (
          <Circle
            cx={12}
            cy={12}
            r={4}
            stroke={color}
            strokeWidth={2.1}
            fill="none"
          />
        )}
        {slotPaths[slot].map((d) => (
          <Path
            key={d}
            d={d}
            stroke={color}
            strokeWidth={2.1}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ))}
      </Svg>
    </View>
  );
}

/**
 * The three daily reminder rows (board JG-OB-navy-14t2): each slot's icon,
 * name and time, which opens the time sheet, and its own switch.
 */
export function ReminderTimeRows({
  times,
  disabled = false,
  onToggle,
  onEditTime,
}: {
  times: DailyReminderTimes;
  disabled?: boolean;
  onToggle: (slot: ReminderSlot, on: boolean) => void;
  onEditTime: (slot: ReminderSlot) => void;
}) {
  const row = useTheme().colors.reminderRow;
  return (
    <View style={styles.list}>
      {reminderSlots.map((slot) => {
        const { on, time } = times[slot];
        const label = slotLabels[slot];
        const shown = formatReminderTime(time);
        const toggle = () => {
          if (!disabled) onToggle(slot, !on);
        };
        return (
          <View
            key={slot}
            testID={`reminder-${slot}`}
            style={[
              styles.row,
              {
                backgroundColor: on ? row.onFill : row.offFill,
                borderColor: on ? row.onBorder : row.offBorder,
                boxShadow: row.lip,
              },
            ]}
          >
            <SlotIcon slot={slot} color={row[slot]} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${label} time, ${shown}`}
              accessibilityHint="Changes the time"
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={() => {
                onEditTime(slot);
              }}
              style={({ pressed }) => [styles.time, pressed && styles.pressed]}
            >
              <Text style={[styles.label, { color: row.label }]}>{label}</Text>
              <View style={styles.timeLine}>
                <Text
                  style={[styles.clock, { color: on ? row.time : row.offTime }]}
                >
                  {shown}
                </Text>
                <Svg width={16} height={16} viewBox="0 0 24 24" aria-hidden>
                  <Path
                    d="M9 6l6 6-6 6"
                    stroke={row.chevron}
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                </Svg>
              </View>
            </Pressable>
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel={`${label} reminder`}
              accessibilityState={{ checked: on, disabled }}
              disabled={disabled}
              hitSlop={8}
              onPress={toggle}
              {...webSwitchProps(on, toggle)}
              style={[
                styles.track,
                { backgroundColor: on ? row.switchOn : row.switchOff },
              ]}
            >
              <View
                style={[
                  styles.knob,
                  on ? styles.knobOn : styles.knobOff,
                  {
                    backgroundColor: on ? row.switchOnKnob : row.switchOffKnob,
                  },
                ]}
              />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  row: {
    minHeight: 78,
    borderRadius: 14,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  chip: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  time: { flex: 1, gap: 5, justifyContent: 'center', minHeight: 44 },
  pressed: { opacity: 0.65 },
  label: {
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '500',
  },
  timeLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  clock: {
    fontFamily: fontFamilies.display,
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '700',
  },
  track: { width: 50, height: 30, borderRadius: 999 },
  knob: {
    position: 'absolute',
    top: 3,
    width: 24,
    height: 24,
    borderRadius: 999,
  },
  knobOn: { left: 23 },
  knobOff: { left: 3 },
});
