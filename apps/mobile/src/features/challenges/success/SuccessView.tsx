import { useContext, useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, type EdgeInsets } from 'react-native-safe-area-context';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { useTheme } from '../../../platform/appearance/appearance';
import { MotionContext } from '../../../platform/motion/motion';
import { fontFamilies, layout, radii } from '../../../theme/tokens';
import {
  badge,
  confetti,
  frame,
  rayLoop,
  rayPulse,
  rays,
  riseDistance,
  starPath,
  successMotionEnd,
  timeline,
  type Confetti,
  type Track,
} from './motion';
import { successArt, type SuccessArt } from './palette';

const useNativeDriver = Platform.OS !== 'web';

/** Samples `at` across `[from, to]` so `Animated` can replay it on the native thread. */
function sampled(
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

const along = (clock: Animated.Value, track: Track) =>
  sampled(clock, track.at, track.start, track.start + track.duration);

const degrees = (value: Animated.AnimatedInterpolation<number>) =>
  value.interpolate({
    inputRange: [-360, 360],
    outputRange: ['-360deg', '360deg'],
  });

/**
 * The Success celebration: rays open behind a hexagon badge, the check draws,
 * confetti bursts from the badge and the copy and Continue rise into place.
 * It plays once when `playing` turns on. With reduced motion it shows the final
 * frame, with no confetti and no turning rays.
 */
export function SuccessView({
  onContinue,
  insets,
  playing = true,
}: {
  onContinue: () => void;
  insets?: EdgeInsets;
  playing?: boolean;
}) {
  const { appearance, colors } = useTheme();
  const art = successArt[appearance];
  // Fixtures and tests outside the motion provider stay still.
  const reduceMotion = useContext(MotionContext)?.reduceMotion ?? true;
  const { width, fontScale } = useWindowDimensions();
  const scale = Math.min(width, layout.maxContentWidth) / frame.width;
  const textScale = scale * Math.max(1, fontScale);

  const [clock] = useState(
    () => new Animated.Value(reduceMotion ? successMotionEnd : 0),
  );
  const [spin] = useState(() => new Animated.Value(0));
  const [finished, setFinished] = useState(false);
  const burst = playing && !reduceMotion && !finished;

  useEffect(() => {
    if (reduceMotion) {
      clock.setValue(successMotionEnd);
      spin.setValue(0);
      return;
    }
    if (!playing) return;
    clock.setValue(0);
    const show = Animated.timing(clock, {
      toValue: successMotionEnd,
      duration: successMotionEnd,
      easing: Easing.linear,
      useNativeDriver,
    });
    const turn = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: rayLoop.duration,
        easing: Easing.linear,
        useNativeDriver,
      }),
    );
    show.start(({ finished: done }) => {
      if (done) setFinished(true);
    });
    turn.start();
    return () => {
      show.stop();
      turn.stop();
    };
  }, [clock, playing, reduceMotion, spin]);

  const Surface = insets ? View : SafeAreaView;
  const rise = (track: Track, distance: number) => ({
    opacity: along(clock, track),
    transform: [
      {
        translateY: along(clock, track).interpolate({
          inputRange: [0, 1],
          outputRange: [distance * scale, 0],
        }),
      },
    ],
  });

  return (
    <Surface
      testID="success-surface"
      style={[
        styles.safe,
        { backgroundColor: colors.background },
        insets && {
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
      {...(!insets
        ? { edges: ['top', 'bottom', 'left', 'right'] as const }
        : {})}
    >
      <Ground
        gradient={colors.backgroundGradient}
        glow={colors.backgroundGlow}
      />
      <View style={styles.frame}>
        <Anchor scale={scale}>
          <Rays art={art} clock={clock} spin={spin} scale={scale} />
        </Anchor>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View
            testID="success-content"
            style={[styles.content, { paddingHorizontal: 28 * scale }]}
          >
            <View
              style={[styles.art, { height: frame.artHeight * scale }]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Badge art={art} clock={clock} scale={scale} />
            </View>
            <Animated.View
              testID="success-title"
              style={[styles.copy, rise(timeline.title, riseDistance.title)]}
            >
              <Text
                accessibilityRole="header"
                style={[
                  styles.heading,
                  {
                    color: colors.text,
                    fontSize: 34 * scale,
                    lineHeight: 40 * textScale,
                    letterSpacing: -0.85 * scale,
                  },
                ]}
              >
                That’s a win!
              </Text>
            </Animated.View>
            <Animated.View
              testID="success-message"
              style={[
                styles.copy,
                { marginTop: 10 * scale },
                rise(timeline.message, riseDistance.message),
              ]}
            >
              <Text
                style={[
                  styles.message,
                  {
                    color: colors.mutedText,
                    fontSize: 15 * scale,
                    lineHeight: 22 * textScale,
                  },
                ]}
              >
                {
                  'You followed through on your challenge.\nTake a moment to enjoy it.'
                }
              </Text>
            </Animated.View>
            <View style={styles.spacer} />
            <Animated.View
              testID="success-action"
              style={[
                styles.action,
                { paddingBottom: 12 * scale },
                rise(timeline.action, riseDistance.action),
              ]}
            >
              <View
                style={[styles.lip, { backgroundColor: colors.primaryLip }]}
              >
                <PrimaryButton label="Continue" onPress={onContinue} />
              </View>
            </Animated.View>
          </View>
        </ScrollView>
        {burst ? (
          <Anchor scale={scale}>
            <ConfettiBurst art={art} clock={clock} scale={scale} />
          </Anchor>
        ) : null}
      </View>
    </Surface>
  );
}

/** The theme's background gradient and its soft glow at the top. */
function Ground({
  gradient,
  glow,
}: {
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
        <LinearGradient id="success-ground" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={gradient[0]} />
          <Stop offset="0.5" stopColor={gradient[1]} />
          <Stop offset="1" stopColor={gradient[2]} />
        </LinearGradient>
        <RadialGradient
          id="success-ground-glow"
          cx="50%"
          cy="-8%"
          rx="120%"
          ry="55%"
        >
          <Stop offset="0" stopColor={glow} stopOpacity="1" />
          <Stop offset="1" stopColor={glow} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#success-ground)" />
      <Rect width="100%" height="100%" fill="url(#success-ground-glow)" />
    </Svg>
  );
}

/** A zero-size layer at the badge center, above or below the scrolling copy. */
function Anchor({ scale, children }: { scale: number; children: ReactNode }) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.anchor, { top: frame.badgeY * scale }]}
    >
      {children}
    </View>
  );
}

function Rays({
  art,
  clock,
  spin,
  scale,
}: {
  art: SuccessArt;
  clock: Animated.Value;
  spin: Animated.Value;
  scale: number;
}) {
  const size = 640 * scale;
  const pulse = sampled(spin, rayPulse, 0, 1, rayLoop.pulses * 8);
  return (
    <Animated.View
      testID="success-rays"
      style={{
        position: 'absolute',
        left: -size / 2,
        top: -size / 2,
        width: size,
        height: size,
        opacity: along(clock, timeline.raysOpacity),
        transform: [
          { scale: Animated.multiply(along(clock, timeline.raysScale), pulse) },
          {
            rotate: spin.interpolate({
              inputRange: [0, 1],
              outputRange: ['0deg', '360deg'],
            }),
          },
        ],
      }}
    >
      <Svg width={size} height={size} viewBox="-320 -320 640 640">
        <Defs>
          <RadialGradient
            id="success-ray-fade"
            cx="0"
            cy="0"
            r={rays.fadeRadius}
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0" stopColor={art.ray} stopOpacity={art.rayOpacity} />
            <Stop offset="1" stopColor={art.ray} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient
            id="success-ray-glow"
            cx="0"
            cy="0"
            r={rays.glowRadius}
            gradientUnits="userSpaceOnUse"
          >
            <Stop
              offset="0"
              stopColor={art.ray}
              stopOpacity={art.glowOpacity}
            />
            <Stop offset="1" stopColor={art.ray} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Path d={rays.path} fill="url(#success-ray-fade)" />
        <Circle r={rays.glowRadius} fill="url(#success-ray-glow)" />
      </Svg>
    </Animated.View>
  );
}

function Badge({
  art,
  clock,
  scale,
}: {
  art: SuccessArt;
  clock: Animated.Value;
  scale: number;
}) {
  const size = badge.size * scale;
  const half = badge.size / 2;
  const box = badge.checkBox;
  const wipe = along(clock, timeline.check);
  const boxWidth = box.width * scale;
  return (
    <Animated.View
      testID="success-badge"
      style={{
        position: 'absolute',
        left: '50%',
        marginLeft: -size / 2,
        top: frame.badgeY * scale - size / 2,
        width: size,
        height: size,
        opacity: along(clock, timeline.badgeOpacity),
        transform: [
          { scale: along(clock, timeline.badgeScale) },
          { rotate: degrees(along(clock, timeline.badgeRotate)) },
        ],
      }}
    >
      <Svg
        width={size}
        height={size}
        viewBox={`${-half} ${-half} ${badge.size} ${badge.size}`}
      >
        <Defs>
          <LinearGradient id="success-badge-face" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={art.badgeTop} />
            <Stop offset="1" stopColor={art.badgeBottom} />
          </LinearGradient>
        </Defs>
        <Path d={badge.rim} fill={art.badgeRim} />
        <Path d={badge.shadow} fill={art.check} fillOpacity={0.12} />
        <Path d={badge.face} fill="url(#success-badge-face)" />
      </Svg>
      <Animated.View
        testID="success-check"
        style={{
          position: 'absolute',
          left: (half + box.left) * scale,
          top: (half + box.top) * scale,
          width: boxWidth,
          height: box.height * scale,
          overflow: 'hidden',
          transform: [
            {
              translateX: wipe.interpolate({
                inputRange: [0, 1],
                outputRange: [-boxWidth, 0],
              }),
            },
          ],
        }}
      >
        <Animated.View
          style={{
            transform: [
              {
                translateX: wipe.interpolate({
                  inputRange: [0, 1],
                  outputRange: [boxWidth, 0],
                }),
              },
            ],
          }}
        >
          <Svg
            width={boxWidth}
            height={box.height * scale}
            viewBox={`${box.left} ${box.top} ${box.width} ${box.height}`}
          >
            <Path
              d={badge.check}
              fill="none"
              stroke={art.check}
              strokeWidth={8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

function ConfettiBurst({
  art,
  clock,
  scale,
}: {
  art: SuccessArt;
  clock: Animated.Value;
  scale: number;
}) {
  return (
    <View testID="success-confetti">
      {confetti.map((piece, index) => (
        <Piece
          key={index}
          piece={piece}
          color={art.confetti[piece.color] ?? art.ray}
          clock={clock}
          scale={scale}
        />
      ))}
    </View>
  );
}

function Piece({
  piece,
  color,
  clock,
  scale,
}: {
  piece: Confetti;
  color: string;
  clock: Animated.Value;
  scale: number;
}) {
  const end = piece.start + piece.life;
  const at = (fn: (t: number) => number, steps = 24) =>
    sampled(clock, fn, piece.start, end, steps);
  const size = (piece.kind === 'star' ? 11 : 8) * piece.size * scale;
  const shape =
    piece.kind === 'star' ? (
      <Svg width={size} height={size} viewBox="-1 -1 2 2">
        <Path d={starPath} fill={color} />
      </Svg>
    ) : (
      <View
        style={{
          width: size,
          height: piece.kind === 'dot' ? size : size * 0.6,
          borderRadius: piece.kind === 'dot' ? size / 2 : radii.small / 2,
          backgroundColor: color,
        }}
      />
    );
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: -size / 2,
        top: -size / 2,
        opacity: at(piece.opacity),
        transform: [
          { translateX: Animated.multiply(at(piece.x), scale) },
          { translateY: Animated.multiply(at(piece.y), scale) },
          { rotate: degrees(at(piece.rotate)) },
          { scaleX: at(piece.scaleX, 8) },
          { scaleY: at(piece.scaleY, 48) },
        ],
      }}
    >
      {shape}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  frame: { flex: 1, overflow: 'hidden' },
  anchor: { position: 'absolute', left: '50%', width: 0, height: 0 },
  scroll: { flexGrow: 1, alignItems: 'center' },
  content: { flexGrow: 1, width: '100%', maxWidth: 420, alignItems: 'center' },
  art: { width: '100%' },
  copy: { width: '100%', alignItems: 'center' },
  heading: {
    width: '100%',
    fontFamily: fontFamilies.display,
    fontWeight: '700',
    textAlign: 'center',
  },
  message: {
    width: '100%',
    fontFamily: fontFamilies.regular,
    fontWeight: '400',
    textAlign: 'center',
  },
  spacer: { flexGrow: 1, minHeight: 24 },
  action: { width: '100%' },
  lip: { borderRadius: radii.pill, paddingBottom: 4 },
});
