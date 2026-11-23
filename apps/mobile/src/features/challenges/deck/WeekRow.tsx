import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../../../platform/appearance/appearance';
import { fontFamilies } from '../../../theme/tokens';
import { weekDayLabel, type WeekDay } from './week';

/** This week's days as rings: checked when the user went out, glowing today. */
export function WeekRow({ days, scale }: { days: WeekDay[]; scale: number }) {
  const { colors } = useTheme();
  // Boards A5 and A6 draw 34pt rings at the 1.2 scale.
  const ring = (34 / 1.2) * scale;
  return (
    <View
      role="list"
      aria-label="This week"
      // Boards A5 and A6 set the row 54px below the header and 35px above
      // the venue tabs.
      style={[styles.row, { marginTop: 2.5 * scale, marginBottom: 9 * scale }]}
    >
      {days.map((day) => (
        <View
          key={day.date}
          role="listitem"
          accessible
          accessibilityLabel={weekDayLabel(day)}
          testID={`week-day-${day.date}`}
          style={[styles.day, { gap: 6 * scale }]}
        >
          <View
            testID={`week-ring-${day.date}`}
            style={[
              styles.ring,
              {
                width: ring,
                height: ring,
                borderWidth: day.today ? 3 : 2.5,
                borderColor: day.today
                  ? colors.primary
                  : day.done
                    ? colors.ring
                    : colors.emptyRing,
                backgroundColor:
                  day.done || day.today ? colors.chip : 'transparent',
                boxShadow: day.today
                  ? `0px 0px 12px 1px ${colors.todayGlow}`
                  : undefined,
              },
            ]}
          >
            {day.done ? (
              <Svg
                // Boards A5 and A6 draw a 17pt check at the 1.2 scale.
                width={(17 / 1.2) * scale}
                height={(17 / 1.2) * scale}
                viewBox="0 0 24 24"
                aria-hidden
              >
                <Path
                  d="M5 12.5l4.5 4.5L19 7.5"
                  fill="none"
                  stroke={colors.primary}
                  strokeWidth={2.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            ) : day.today ? (
              <Text
                style={[
                  styles.date,
                  {
                    color: colors.text,
                    fontSize: 11 * scale,
                    lineHeight: 13 * scale,
                  },
                ]}
              >
                {day.dayOfMonth}
              </Text>
            ) : null}
          </View>
          <Text
            style={[
              styles.weekday,
              {
                color:
                  day.done || day.today ? colors.primary : colors.mutedText,
                fontSize: 8.5 * scale,
                lineHeight: 10 * scale,
              },
            ]}
          >
            {day.weekday}
          </Text>
        </View>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  day: { alignItems: 'center', minWidth: 36 },
  ring: {
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  date: { fontFamily: fontFamilies.bold },
  weekday: { fontFamily: fontFamilies.bold, letterSpacing: 0.5 },
});
