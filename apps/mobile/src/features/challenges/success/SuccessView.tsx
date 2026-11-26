import { useContext, useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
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
  Stop,
} from 'react-native-svg';
import { Ground } from '../../../components/Ground';
import { useNoticeAnchor } from '../../../components/notice/clearance';
import { useTheme } from '../../../platform/appearance/appearance';
import { MotionContext } from '../../../platform/motion/motion';
import { fontFamilies, layout, radii } from '../../../theme/tokens';
import { CelebrationButton } from './CelebrationButton';
import {
  badge,
  confetti,
  frame,
  rays,
  raysPulse,
  raysTurn,
  riseDistance,
  starPath,
  successMotionEnd,
  timeline,
  type Confetti,
  type Track,
} from './motion';
import { successMessage } from './copy';
import { successArt, type SuccessArt } from './palette';
import { along, degrees, sampled, useNativeDriver } from './scene';
import { stopPaint } from '../../../theme/stop-paint';

/**
 * The Success celebration: rays open behind a hexagon badge, the check draws,
 * confetti bursts from the badge, the copy rises, and Continue rises into
 * place. It plays once when `playing` turns on, and the rays hold their pose
 * when it ends. With reduced motion it shows the final frame, with no
 * confetti. The badge and its copy sit centered in the space above Continue.
 */
export function SuccessView({
  onContinue,
  message = successMessage(),
  insets,
  playing = true,
}: {
  onContinue: () => void;
  /** The line under the title. It names the place for a logged approach. */
  message?: string;
  insets?: EdgeInsets;
  playing?: boolean;
}) {
  const { appearance, colors } = useTheme();
  const { setAnchor: anchorNotices, onLayout: measureNoticeAnchor } =
    useNoticeAnchor();
  const art = successArt[appearance];
  // Fixtures and tests outside the motion provider stay still.
  const reduceMotion = useContext(MotionContext)?.reduceMotion ?? true;
  const { width, fontScale } = useWindowDimensions();
  const scale = Math.min(width, layout.maxContentWidth) / frame.width;
  const textScale = scale * Math.max(1, fontScale);

  const [clock] = useState(
    () => new Animated.Value(reduceMotion ? successMotionEnd : 0),
  );
  const [finished, setFinished] = useState(false);
  const burst = playing && !reduceMotion && !finished;

  useEffect(() => {
    if (reduceMotion) {
      clock.setValue(successMotionEnd);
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
    show.start(({ finished: done }) => {
      if (done) setFinished(true);
    });
    return () => show.stop();
  }, [clock, playing, reduceMotion]);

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
      <Ground />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View
          testID="success-content"
          style={[styles.content, { paddingHorizontal: 20 * scale }]}
        >
          <View style={styles.spacer} />
          <View testID="success-hero" style={styles.hero}>
            <Anchor scale={scale}>
              <Rays art={art} clock={clock} scale={scale} />
            </Anchor>
            <View
              style={[styles.art, { height: frame.artHeight * scale }]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Badge art={art} clock={clock} scale={scale} />
            </View>
            <Animated.View
              testID="success-title"
              style={[
                styles.copy,
                { paddingHorizontal: 4 * scale },
                rise(timeline.title, riseDistance.title),
              ]}
            >
              <Text
                accessibilityRole="header"
                style={[
                  styles.heading,
                  {
                    color: colors.text,
                    fontSize: 31 * scale,
                    lineHeight: 34.1 * textScale,
                    letterSpacing: -0.6 * scale,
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
                { marginTop: 10 * scale, paddingHorizontal: 4 * scale },
                rise(timeline.message, riseDistance.message),
              ]}
            >
              <Text
                style={[
                  styles.message,
                  {
                    color: colors.supportingText,
                    fontSize: 14.5 * scale,
                    lineHeight: 21 * textScale,
                  },
                ]}
              >
                {message}
              </Text>
            </Animated.View>
            {burst ? (
              <Anchor scale={scale}>
                <ConfettiBurst art={art} clock={clock} scale={scale} />
              </Anchor>
            ) : null}
          </View>
          <View style={[styles.spacer, styles.lowerSpacer]} />
          {/* Measured outside the rise, so a notice sits above the resting button. */}
          <View
            ref={anchorNotices}
            onLayout={measureNoticeAnchor}
            style={styles.action}
          >
            <Animated.View
              testID="success-action"
              style={[
                styles.action,
                { paddingBottom: 6 * scale },
                rise(timeline.action, riseDistance.action),
              ]}
            >
              <CelebrationButton label="Continue" onPress={onContinue} />
            </Animated.View>
          </View>
        </View>
      </ScrollView>
    </Surface>
  );
}

/** A zero-size layer at the badge center, behind or above the copy. */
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
  scale,
}: {
  art: SuccessArt;
  clock: Animated.Value;
  scale: number;
}) {
  const size = 640 * scale;
  // The breath has a period near 2.6 s, so it needs more samples than a rise.
  const pulse = sampled(clock, raysPulse.at, 0, successMotionEnd, 64);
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
          { rotate: degrees(along(clock, raysTurn)) },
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
            {rays.fadeStops.map(([offset, share]) => (
              <Stop
                key={offset}
                offset={offset}
                {...stopPaint(art.ray, art.rayOpacity * share)}
              />
            ))}
          </RadialGradient>
          <RadialGradient
            id="success-ray-glow"
            cx="0"
            cy="0"
            r={rays.glowRadius}
            gradientUnits="userSpaceOnUse"
          >
            {rays.glowStops.map(([offset, share]) => (
              <Stop
                key={offset}
                offset={offset}
                {...stopPaint(art.ray, art.glowOpacity * share)}
              />
            ))}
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
            <Stop offset="0" {...stopPaint(art.badgeTop)} />
            <Stop offset="1" {...stopPaint(art.badgeBottom)} />
          </LinearGradient>
        </Defs>
        <Path
          d={badge.shadow}
          fill={art.badgeBottom}
          stroke={art.badgeBottom}
          strokeWidth={badge.edgeWidth}
          strokeLinejoin="round"
        />
        <Path
          d={badge.face}
          fill="url(#success-badge-face)"
          stroke="url(#success-badge-face)"
          strokeWidth={badge.edgeWidth}
          strokeLinejoin="round"
        />
        <Path
          d={badge.outline}
          fill="none"
          stroke={art.badgeOutline}
          strokeWidth={badge.outlineWidth}
          strokeLinejoin="round"
        />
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
              strokeWidth={badge.checkWidth}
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
  anchor: { position: 'absolute', left: '50%', width: 0, height: 0 },
  // The rays and confetti reach past the copy. Clipping them here keeps them
  // from widening or lengthening what scrolls.
  scroll: { flexGrow: 1, alignItems: 'center', overflow: 'hidden' },
  content: { flexGrow: 1, width: '100%', maxWidth: 420, alignItems: 'center' },
  // Above Continue, so confetti falls in front of it as on the board.
  hero: { width: '100%', alignItems: 'center', zIndex: 1 },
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
  spacer: { flexGrow: 1 },
  lowerSpacer: { minHeight: 24 },
  action: { width: '100%' },
});
