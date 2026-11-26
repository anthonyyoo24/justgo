import { useContext, useEffect, useId, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  ClipPath,
  Defs,
  G,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
import { useTheme } from '../../platform/appearance/appearance';
import { MotionContext } from '../../platform/motion/motion';
import { colors } from '../../theme/tokens';
import { stopPaint } from '../../theme/stop-paint';
import {
  capRect,
  gOutline,
  gPen,
  gPenLength,
  markHeight,
  markViewBox,
  markWidth,
  oOutline,
  oPen,
  oPenLength,
  penWidth,
} from './go-mark';
import { finishDuration, penCycleMs, penFrame } from './pen-loop';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedRect = Animated.createAnimatedComponent(Rect);

/**
 * Quiet startup presentation while fonts, saved data or admission resolve.
 * On a phone the GO mark writes itself on a loop (board 5b) unless Reduce
 * Motion is on. Set `finishing` to end the loop: it plays the rest of the
 * cycle at double speed and calls `onFinished` on the whole mark.
 */
export function AppLoadingScreen({
  label = 'Loading JustGO',
  finishing = false,
  onFinished,
}: {
  label?: string;
  finishing?: boolean;
  onFinished?: () => void;
}) {
  const theme = useTheme();
  // Outside the motion provider (font loading, behind the native splash) the
  // preference is unknown, so the mark stays still.
  const motion = useContext(MotionContext);
  const animate =
    Platform.OS !== 'web' &&
    !!motion &&
    !motion.loading &&
    !motion.reduceMotion;
  const progress = useSharedValue(0);
  const finished = useRef(onFinished);
  useEffect(() => {
    finished.current = onFinished;
  });
  const finishStarted = useRef(false);
  const id = `loading-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`;

  useEffect(() => {
    if (!animate || finishStarted.current) return;
    progress.set(
      withRepeat(
        withTiming(1, { duration: penCycleMs, easing: Easing.linear }),
        -1,
      ),
    );
    return () => {
      cancelAnimation(progress);
      progress.set(0);
    };
  }, [animate, progress]);

  // The hand-off runs once, even if readiness flickers, and is dropped only
  // when the screen goes away.
  const handOff = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(handOff.current), []);
  useEffect(() => {
    if (!finishing || finishStarted.current) return;
    finishStarted.current = true;
    const done = () => finished.current?.();
    if (!animate) {
      done();
      return;
    }
    // Reading a shared value on the JS thread returns the UI thread's frame.
    const rest = finishDuration(progress.get());
    if (rest === 0) {
      cancelAnimation(progress);
      progress.set(0);
      done();
      return;
    }
    // The last 8% of a cycle is the whole mark, 96 ms at double speed, so a
    // timer that starts a frame before the animation still hands off on it.
    progress.set(withTiming(1, { duration: rest, easing: Easing.linear }));
    handOff.current = setTimeout(done, rest);
  }, [finishing, animate, progress]);

  const gProps = useAnimatedProps(() => ({
    strokeDashoffset: penFrame(progress.get()).g * gPenLength,
  }));
  const oProps = useAnimatedProps(() => ({
    strokeDashoffset: penFrame(progress.get()).o * oPenLength,
  }));
  const capProps = useAnimatedProps(() => ({
    opacity: penFrame(progress.get()).cap,
  }));

  const dark = theme.appearance === 'dark';
  // Board 5b: the cream mark on the navy gradient, or navy on flat cream.
  const ink = dark ? colors.cream : colors.navy;
  const gradient = theme.colors.backgroundGradient;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      style={[styles.canvas, { backgroundColor: theme.colors.background }]}
    >
      {dark ? (
        <Svg
          testID="loading-ground"
          style={StyleSheet.absoluteFill}
          width="100%"
          height="100%"
          preserveAspectRatio="none"
          viewBox="0 0 1 1"
        >
          <Defs>
            <LinearGradient id={`${id}-ground`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" {...stopPaint(gradient[0])} />
              <Stop offset="0.5" {...stopPaint(gradient[1])} />
              <Stop offset="1" {...stopPaint(gradient[2])} />
            </LinearGradient>
          </Defs>
          <Rect width="1" height="1" fill={`url(#${id}-ground)`} />
        </Svg>
      ) : null}
      {/* A positioned layer paints above the absolute ground on web too. */}
      <View testID="loading-mark-layer" style={styles.mark}>
        <Svg
          testID="loading-mark"
          width={markWidth}
          height={markHeight}
          viewBox={markViewBox}
          preserveAspectRatio="none"
        >
          <Defs>
            <ClipPath id={`${id}-g`}>
              <Path d={gOutline} />
            </ClipPath>
            <ClipPath id={`${id}-o`}>
              <Path d={oOutline} />
            </ClipPath>
          </Defs>
          <G clipPath={`url(#${id}-g)`}>
            <AnimatedPath
              testID="loading-mark-g"
              d={gPen}
              fill="none"
              stroke={ink}
              strokeWidth={penWidth}
              strokeDasharray={[gPenLength, gPenLength]}
              animatedProps={gProps}
            />
          </G>
          <G clipPath={`url(#${id}-o)`}>
            <AnimatedPath
              testID="loading-mark-o"
              d={oPen}
              fill="none"
              stroke={ink}
              strokeWidth={penWidth}
              strokeDasharray={[oPenLength, oPenLength]}
              animatedProps={oProps}
            />
            <AnimatedRect
              testID="loading-mark-cap"
              {...capRect}
              fill={ink}
              animatedProps={capProps}
            />
          </G>
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: { position: 'relative' },
});
