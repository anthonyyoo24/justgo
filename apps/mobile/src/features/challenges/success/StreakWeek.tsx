import { Animated, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useTheme } from '../../../platform/appearance/appearance';
import { fontFamilies } from '../../../theme/tokens';
import { weekDayLabel, type WeekDay } from '../deck/week';
import { flame, flameIcon, streakTimeline } from './motion';
import { flameArt, weekArt } from './palette';
import { along, useSvgId } from './scene';
import { stopPaint } from '../../../theme/stop-paint';

/**
 * The streak screen's week from the motion board: a small flame in the ring
 * of each day the user went out, and today's flame pops into its glowing ring
 * near the end of the scene. Days without a challenge keep a quiet ring.
 */
export function StreakWeek({
  days,
  clock,
  scale,
  textScale,
}: {
  days: WeekDay[];
  clock: Animated.Value;
  scale: number;
  textScale: number;
}) {
  const { appearance, colors } = useTheme();
  const quiet = weekArt[appearance];
  const dot = 36 * scale;
  return (
    <View role="list" aria-label="This week" style={styles.row}>
      {days.map((day) => {
        const lit = day.done || day.today;
        return (
          <View
            key={day.date}
            role="listitem"
            accessible
            accessibilityLabel={weekDayLabel(day)}
            testID={`streak-day-${day.date}`}
            style={[styles.day, { gap: 6 * scale }]}
          >
            <View
              testID={`streak-ring-${day.date}`}
              style={[
                styles.dot,
                { width: dot, height: dot },
                day.today
                  ? {
                      borderWidth: 3,
                      borderColor: colors.primary,
                      backgroundColor: colors.chip,
                      boxShadow: `0px 0px 10px 1px ${quiet.todayGlow}`,
                    }
                  : day.done
                    ? {
                        borderWidth: 2.5,
                        borderColor: colors.ring,
                        backgroundColor: colors.chip,
                      }
                    : { borderWidth: 2.5, borderColor: quiet.ring },
              ]}
            >
              {day.today && day.done ? (
                <Animated.View
                  testID="streak-today-flame"
                  style={{
                    opacity: along(clock, streakTimeline.todayOpacity),
                    transform: [
                      { scale: along(clock, streakTimeline.todayScale) },
                    ],
                  }}
                >
                  <FlameIcon scale={scale} />
                </Animated.View>
              ) : day.done ? (
                <FlameIcon scale={scale} />
              ) : null}
            </View>
            <Text
              style={[
                styles.name,
                {
                  color: lit ? colors.primary : quiet.quietName,
                  fontSize: 10 * scale,
                  lineHeight: 10 * textScale,
                  letterSpacing: 0.5 * scale,
                },
              ]}
            >
              {day.weekday}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function FlameIcon({ scale }: { scale: number }) {
  const { appearance } = useTheme();
  const art = flameArt[appearance];
  const outerId = useSvgId('streak-day-flame');
  const coreId = useSvgId('streak-day-flame-core');
  return (
    <Svg
      width={18 * scale}
      height={20 * scale}
      viewBox={flame.viewBox}
      aria-hidden
    >
      <Defs>
        <LinearGradient id={outerId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" {...stopPaint(art.top)} />
          <Stop offset="0.5" {...stopPaint(art.mid)} />
          <Stop offset="1" {...stopPaint(art.bottom)} />
        </LinearGradient>
        <LinearGradient id={coreId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" {...stopPaint(art.bottom)} />
          <Stop offset="1" {...stopPaint(art.core)} />
        </LinearGradient>
      </Defs>
      <Path d={flameIcon.outer} fill={`url(#${outerId})`} />
      <Path d={flameIcon.core} fill={`url(#${coreId})`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  row: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  day: { alignItems: 'center' },
  dot: {
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontFamily: fontFamilies.bold, fontWeight: '700' },
});
