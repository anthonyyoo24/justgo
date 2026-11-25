import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useTheme } from '../../../platform/appearance/appearance';
import { useReduceMotion } from '../../../platform/motion/motion';
import type { StreakBand as Band } from './streak-bands';

export const DAY = 38;
export const ROW = 50;
const column = 100 / 7;
const extend = 320;
const percent = { inputRange: [0, 100], outputRange: ['0%', '100%'] };

/**
 * One joined run, as board P1B-S6 draws it: a pill through the run's day
 * circles with a dim fill and a 2pt ring. The outer box spans the first and
 * last day centers so it can grow in percent of the grid; the pill reaches a
 * circle's radius past each end.
 *
 * A band draws at its full length from its first frame, so Progress never
 * opens on active days without their pill. While the screen is `visible`, a
 * run that gains or loses a day slides its end to the new day. Behind another
 * tab, or with Reduce Motion on, it jumps there.
 */
export function StreakBand({
  band,
  visible,
}: {
  band: Band;
  visible: boolean;
}) {
  const reduceMotion = useReduceMotion();
  const { colors } = useTheme();
  const span = (band.length - 1) * column;
  const [width] = useState(() => new Animated.Value(span));
  const drawn = useRef(span);
  useEffect(() => {
    if (reduceMotion || !visible) {
      width.stopAnimation();
      width.setValue(span);
      drawn.current = span;
      return;
    }
    if (drawn.current === span) return;
    drawn.current = span;
    // Starting a timing stops one still running on the same value.
    Animated.timing(width, {
      toValue: span,
      duration: extend,
      easing: Easing.out(Easing.cubic),
      isInteraction: false,
      useNativeDriver: false,
    }).start();
  }, [reduceMotion, span, visible, width]);
  useEffect(() => () => width.stopAnimation(), [width]);

  return (
    <Animated.View
      testID={`streak-band-${band.start}`}
      aria-hidden
      pointerEvents="none"
      style={[
        styles.band,
        {
          top: band.row * ROW + (ROW - DAY) / 2,
          left: `${(band.column + 0.5) * column}%`,
          width: width.interpolate(percent),
        },
      ]}
    >
      <View
        testID={`streak-band-pill-${band.start}`}
        style={[
          styles.pill,
          { backgroundColor: colors.chip, borderColor: colors.ring },
        ]}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  band: { position: 'absolute', height: DAY },
  pill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: -DAY / 2,
    right: -DAY / 2,
    borderRadius: DAY / 2,
    borderWidth: 2,
  },
});
