import { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ScaledText as Text } from '../../components/typography/ScaledText';
import { useTheme } from '../../platform/appearance/appearance';
import { fontFamilies } from '../../theme/tokens';
import type { ReminderTime } from '../../app-support/notifications/daily-reminders';
import {
  formatReminderTime,
  fromClock,
  toClock,
  type ClockTime,
  type Meridiem,
} from './reminder-time';

// The sheet board (14t2b) draws 26pt rows, seven at a time, with the chosen
// row in the middle and the others fading by distance.
const rowHeight = 26;
const reach = 3;
const faces = [
  { fontSize: 21, opacity: 1, fontFamily: fontFamilies.medium },
  { fontSize: 18, opacity: 0.55, fontFamily: fontFamilies.regular },
  { fontSize: 16, opacity: 0.3, fontFamily: fontFamilies.regular },
  { fontSize: 14, opacity: 0.14, fontFamily: fontFamilies.regular },
] as const;

const hours = Array.from({ length: 12 }, (_, index) => index + 1);
const minutes = Array.from({ length: 60 }, (_, index) => index);
const meridiems: readonly Meridiem[] = ['AM', 'PM'];

function at<T>(list: readonly T[], circular: boolean, position: number) {
  if (circular)
    return list[((position % list.length) + list.length) % list.length];
  return position >= 0 && position < list.length ? list[position] : undefined;
}

function step<T>(
  list: readonly T[],
  circular: boolean,
  from: number,
  by: number,
) {
  if (circular) return at(list, true, from + by);
  return list[Math.min(list.length - 1, Math.max(0, from + by))];
}

function WheelColumn<T extends string | number>({
  label,
  values,
  value,
  circular,
  width,
  align,
  format,
  onChange,
}: {
  label: string;
  values: readonly T[];
  value: T;
  circular: boolean;
  width: number;
  align: 'flex-start' | 'center' | 'flex-end';
  format: (value: T) => string;
  onChange: (value: T) => void;
}) {
  const { colors } = useTheme();
  const index = values.indexOf(value);
  // Where the current touch started, and the row it started on.
  const drag = useRef({ x: 0, y: 0, from: index });
  const shown = format(value);
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: shown }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => {
        const by = nativeEvent.actionName === 'increment' ? 1 : -1;
        const next = step(values, circular, index, by);
        if (next !== undefined && next !== value) onChange(next);
      }}
      style={[styles.column, { width, alignItems: align }]}
      // A vertical drag turns the wheel a row for every 26pt. Taps on a row
      // still reach it, since web's scroll views do not snap.
      onStartShouldSetResponderCapture={({ nativeEvent }) => {
        drag.current = {
          x: nativeEvent.pageX,
          y: nativeEvent.pageY,
          from: index,
        };
        return false;
      }}
      onMoveShouldSetResponder={({ nativeEvent }) => {
        const dx = nativeEvent.pageX - drag.current.x;
        const dy = nativeEvent.pageY - drag.current.y;
        return Math.abs(dy) > 4 && Math.abs(dy) > Math.abs(dx);
      }}
      onResponderTerminationRequest={() => false}
      onResponderMove={({ nativeEvent }) => {
        const by = Math.round(
          -(nativeEvent.pageY - drag.current.y) / rowHeight,
        );
        const next = step(values, circular, drag.current.from, by);
        if (next !== undefined && next !== value) onChange(next);
      }}
    >
      {Array.from({ length: reach * 2 + 1 }, (_, slot) => {
        const distance = slot - reach;
        const item = at(values, circular, index + distance);
        const face = faces[Math.abs(distance)] ?? faces[reach];
        return (
          <Pressable
            key={distance}
            disabled={item === undefined || distance === 0}
            importantForAccessibility="no"
            accessibilityElementsHidden
            onPress={() => {
              if (item !== undefined) onChange(item);
            }}
            style={styles.item}
          >
            <Text
              style={[
                styles.text,
                face,
                { color: colors.reminderRow.wheelText },
              ]}
            >
              {item === undefined ? '' : format(item)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * The reminder time wheel: hour, minute and AM or PM columns. Each column is
 * one adjustable control for VoiceOver, turns with a vertical drag, and takes
 * a tap on any row it shows.
 */
export function ReminderTimeWheel({
  time,
  onChange,
}: {
  time: ReminderTime;
  onChange: (time: ReminderTime) => void;
}) {
  const { colors } = useTheme();
  const clock = toClock(time);
  const change = (next: Partial<ClockTime>) => {
    onChange(fromClock({ ...clock, ...next }));
  };
  return (
    <View
      accessibilityLabel={`Reminder time, ${formatReminderTime(time)}`}
      style={styles.wheel}
    >
      <View
        pointerEvents="none"
        style={[styles.band, { backgroundColor: colors.reminderRow.wheelBand }]}
      />
      <WheelColumn
        label="Hour"
        values={hours}
        value={clock.hour12}
        circular
        width={40}
        align="flex-end"
        format={String}
        onChange={(hour12) => {
          change({ hour12 });
        }}
      />
      <WheelColumn
        label="Minute"
        values={minutes}
        value={clock.minute}
        circular
        width={40}
        align="center"
        format={(minute) => String(minute).padStart(2, '0')}
        onChange={(minute) => {
          change({ minute });
        }}
      />
      <WheelColumn
        label="AM or PM"
        values={meridiems}
        value={clock.meridiem}
        circular={false}
        width={44}
        align="flex-start"
        format={String}
        onChange={(meridiem) => {
          change({ meridiem });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wheel: {
    height: rowHeight * (reach * 2 + 1),
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 22,
  },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: rowHeight * reach - 4,
    height: 34,
    borderRadius: 10,
  },
  column: { height: rowHeight * (reach * 2 + 1) },
  item: { height: rowHeight, justifyContent: 'center' },
  text: { fontVariant: ['tabular-nums'] },
});
