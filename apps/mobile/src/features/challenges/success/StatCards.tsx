import { useMemo } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../../../platform/appearance/appearance';
import { fontFamilies } from '../../../theme/tokens';
import { countedTo, statCard, statCount, successMotionEnd } from './motion';
import { statArt } from './palette';
import { along, useFrameClock } from './scene';

const icons = {
  streak:
    'M12 3c.6 3.2 4.8 5.4 4.8 10a4.8 4.8 0 01-9.6 0c0-2.2 1.1-3.6 2.3-4.7.2 1.6.9 2.6 1.9 3.1C11 9 11.2 5.6 12 3z',
  week: 'M5 12.5l4.2 4.2L19 7',
} as const;

const days = (count: number) => (count === 1 ? '1 day' : `${count} days`);

/**
 * The Success stat cards from the motion board: the current streak and this
 * week's days out. They pop in one at a time and their values count up.
 * `thisWeek` is null while saved activity loads, so the row keeps its space.
 */
export function StatCards({
  streak,
  thisWeek,
  clock,
  running,
  scale,
  textScale,
}: {
  streak: number;
  thisWeek: number | null;
  clock: Animated.Value;
  /** Counts the values up while the Success timeline plays. */
  running: boolean;
  scale: number;
  textScale: number;
}) {
  const { appearance } = useTheme();
  const art = statArt[appearance];
  const t = useFrameClock(successMotionEnd, running);
  const motion = useMemo(
    () =>
      [0, 1].map((index) => {
        const card = statCard(index);
        return {
          opacity: along(clock, card.opacity),
          translateY: along(clock, card.translateY),
          scale: along(clock, card.scale),
        };
      }),
    [clock],
  );
  const cards = [
    {
      key: 'streak',
      title: 'STREAK',
      color: art.streak,
      icon: icons.streak,
      label: `Streak, ${days(streak)}`,
      value: days(countedTo(streak, statCount(0, t))),
    },
    {
      key: 'week',
      title: 'THIS WEEK',
      color: art.week,
      icon: icons.week,
      label: `This week, ${thisWeek ?? 0} of 7`,
      value: `${countedTo(thisWeek ?? 0, statCount(1, t))} of 7`,
    },
  ] as const;
  return (
    <View
      testID="success-stats"
      style={[styles.row, { gap: 10 * scale, minHeight: 71.5 * textScale }]}
    >
      {thisWeek === null
        ? null
        : cards.map((card, index) => {
            const pop = motion[index];
            return (
              <Animated.View
                key={card.key}
                testID={`success-stat-${card.key}`}
                accessible
                accessibilityLabel={card.label}
                style={[
                  styles.card,
                  {
                    borderColor: card.color,
                    backgroundColor: card.color,
                    borderRadius: 16 * scale,
                    opacity: pop?.opacity,
                    transform: [
                      {
                        translateY: Animated.multiply(
                          pop?.translateY ?? 0,
                          scale,
                        ),
                      },
                      { scale: pop?.scale ?? 1 },
                    ],
                  },
                ]}
              >
                <Text
                  style={[
                    styles.title,
                    {
                      color: art.label,
                      fontSize: 10.5 * scale,
                      lineHeight: 10.5 * textScale,
                      letterSpacing: 0.8 * scale,
                      paddingTop: 6 * scale,
                      paddingBottom: 5 * scale,
                    },
                  ]}
                >
                  {card.title}
                </Text>
                <View
                  style={[
                    styles.body,
                    {
                      backgroundColor: art.body,
                      minHeight: 46 * scale,
                      gap: 6 * scale,
                      borderTopLeftRadius: 13 * scale,
                      borderTopRightRadius: 13 * scale,
                      borderBottomLeftRadius: 14 * scale,
                      borderBottomRightRadius: 14 * scale,
                    },
                  ]}
                >
                  <Svg
                    width={17 * scale}
                    height={17 * scale}
                    viewBox="0 0 24 24"
                    aria-hidden
                  >
                    <Path
                      d={card.icon}
                      fill="none"
                      stroke={art.value ?? card.color}
                      strokeWidth={2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                  <Text
                    style={[
                      styles.value,
                      {
                        color: art.value ?? card.color,
                        fontSize: 18 * scale,
                        lineHeight: 22 * textScale,
                      },
                    ]}
                  >
                    {card.value}
                  </Text>
                </View>
              </Animated.View>
            );
          })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { width: '100%', flexDirection: 'row' },
  card: { flex: 1, borderWidth: 2, overflow: 'hidden' },
  title: {
    fontFamily: fontFamilies.bold,
    fontWeight: '700',
    textAlign: 'center',
  },
  body: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    fontFamily: fontFamilies.bold,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
