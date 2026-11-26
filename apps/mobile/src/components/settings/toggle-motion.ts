import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform } from 'react-native';

/**
 * Progress from 0 (off) to 1 (on) for a Settings control that slides between
 * two states. A change eases over 200 ms, and Reduce Motion jumps to the end.
 */
export function useToggleProgress(value: boolean, reduceMotion: boolean) {
  const [progress] = useState(() => new Animated.Value(value ? 1 : 0));
  const previousValue = useRef(value);
  useEffect(() => {
    const changed = previousValue.current !== value;
    previousValue.current = value;
    if (reduceMotion) {
      progress.setValue(value ? 1 : 0);
      return;
    }
    if (!changed) return;
    const animation = Animated.timing(progress, {
      toValue: value ? 1 : 0,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reduceMotion, value]);
  return progress;
}
