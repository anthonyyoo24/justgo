import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useTheme } from '../../../platform/appearance/appearance';
import { useReduceMotion } from '../../../platform/motion/motion';
import type { StreakBand as Band } from './streak-bands';

export const DAY = 38;
export const ROW = 50;
const column = 100 / 7;
const appear = { fade: 200, grow: 420, rowDelay: 60 };
const extend = 320;
const percent = { inputRange: [0, 100], outputRange: ['0%', '100%'] };

/**
 * One joined run, as board P1B-S6 draws it: a pill through the run's day
 * circles with a dim fill and a 2pt ring. The outer box spans the first and
 * last day centers so it can grow in percent of the grid; the pill reaches a
 * circle's radius past each end.
 *
 * While `play` is on, a band that was not showing fades in and grows from its
 * first day, one row after another, and a run that gains or loses a day
 * slides its end to the new day. Reduce Motion draws the end state.
 */
export function StreakBand({ band, play }: { band: Band; play: boolean }) {
  const reduceMotion = useReduceMotion();
  const { colors } = useTheme();
  const span = (band.length - 1) * column;
  const [motion] = useState(() => ({
    span: new Animated.Value(reduceMotion ? span : 0),
    opacity: new Animated.Value(reduceMotion ? 1 : 0),
  }));
  const shown = useRef(false);
  useEffect(() => {
    if (reduceMotion || !play) {
      motion.span.setValue(reduceMotion ? span : 0);
      motion.opacity.setValue(reduceMotion ? 1 : 0);
      shown.current = reduceMotion;
      return;
    }
    const delay = shown.current ? 0 : band.row * appear.rowDelay;
    const timing = (value: Animated.Value, toValue: number, duration: number) =>
      Animated.timing(value, {
        toValue,
        duration,
        delay,
        easing: Easing.out(Easing.cubic),
        isInteraction: false,
        useNativeDriver: false,
      });
    const animation = Animated.parallel([
      timing(motion.opacity, 1, appear.fade),
      timing(motion.span, span, shown.current ? extend : appear.grow),
    ]);
    shown.current = true;
    animation.start();
    return () => animation.stop();
  }, [band.row, motion, play, reduceMotion, span]);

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
          width: motion.span.interpolate(percent),
          opacity: motion.opacity,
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
