import { useEffect, useId, useState } from 'react';
import { Animated, Platform, StyleSheet } from 'react-native';
import Svg, {
  Defs,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import type { Track } from './motion';
import { stopPaint } from '../../../theme/stop-paint';

/** Shared by the Success and streak scenes. */
export const useNativeDriver = Platform.OS !== 'web';

/**
 * A gradient id unique to this mounted instance. Web keeps earlier screens in
 * the DOM, so a fixed id such as the deck chip's `streak-flame` would make
 * `url(#…)` resolve to another screen's gradient.
 */
export function useSvgId(prefix: string) {
  return `${prefix}-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`;
}

/** Samples `at` across `[from, to]` so `Animated` can replay it on the native thread. */
export function sampled(
  value: Animated.Value,
  at: (t: number) => number,
  from: number,
  to: number,
  steps = 16,
) {
  const inputRange = Array.from(
    { length: steps + 1 },
    (_, i) => from + ((to - from) * i) / steps,
  );
  return value.interpolate({
    inputRange: [from - 1, ...inputRange, to + 1],
    outputRange: [at(from - 1), ...inputRange.map(at), at(to + 1)],
    extrapolate: 'clamp',
  });
}

/**
 * Milliseconds since `running` turned on, redrawn every frame until `end`.
 * For what `Animated` cannot drive: a morphing path, particles or a counting
 * number. It reads `end` while `running` is off, so a still scene shows its
 * final frame.
 */
export function useFrameClock(end: number, running: boolean) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let began: number | null = null;
    // The first frame sets 0, so a restarted scene begins again.
    const tick = (now: number) => {
      began ??= now;
      const elapsed = Math.min(end, now - began);
      setT(elapsed);
      if (elapsed < end) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [end, running]);
  return running ? t : end;
}

export const along = (clock: Animated.Value, track: Track) =>
  sampled(clock, track.at, track.start, track.start + track.duration);

export const degrees = (value: Animated.AnimatedInterpolation<number>) =>
  value.interpolate({
    inputRange: [-360, 360],
    outputRange: ['-360deg', '360deg'],
  });

/** The theme's background gradient and its soft glow at the top. */
export function Ground({
  id,
  gradient,
  glow,
}: {
  id: string;
  gradient: readonly [string, string, string];
  glow: string;
}) {
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
      aria-hidden
      pointerEvents="none"
    >
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" {...stopPaint(gradient[0])} />
          <Stop offset="0.5" {...stopPaint(gradient[1])} />
          <Stop offset="1" {...stopPaint(gradient[2])} />
        </LinearGradient>
        <RadialGradient id={`${id}-glow`} cx="50%" cy="-8%" rx="120%" ry="55%">
          <Stop offset="0" {...stopPaint(glow)} />
          <Stop offset="1" {...stopPaint(glow, 0)} />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
      <Rect width="100%" height="100%" fill={`url(#${id}-glow)`} />
    </Svg>
  );
}
