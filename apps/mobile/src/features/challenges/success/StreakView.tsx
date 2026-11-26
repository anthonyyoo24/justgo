import { useContext, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
import { Ground } from '../../../components/Ground';
import { useTheme } from '../../../platform/appearance/appearance';
import { MotionContext } from '../../../platform/motion/motion';
import { useHapticFeedback } from '../../../platform/haptics/haptics';
import { fontFamilies, layout } from '../../../theme/tokens';
import type { WeekDay } from '../deck/week';
import { CelebrationButton } from './CelebrationButton';
import {
  embers,
  flame,
  flameShape,
  frame,
  sparkOrigin,
  sparks,
  streakMotionEnd,
  streakRise,
  streakTimeline,
  type Spark,
  type Track,
} from './motion';
import { flameArt, type FlameArt } from './palette';
import { along, useFrameClock, useNativeDriver, useSvgId } from './scene';
import { StreakWeek } from './StreakWeek';
import { stopPaint } from '../../../theme/stop-paint';

/** The flame grows about the middle of its base. */
const flameOrigin = '50% 96%';
/** Where the title starts, below the flame, in frame points. */
const titleTop = 358;
/** The particle layer's height in frame points, enough for the lowest spark. */
const particleHeight = 420;

/**
 * The streak screen from the motion board: a flame grows with one overshoot,
 * the title and this week rise in under it, the flame idles and sheds embers,
 * then bursts into streaks and small shapes. Today's flame pops into its ring
 * and Continue follows. The flame settles to rest when the scene ends. With
 * reduced motion it shows that final frame, with no particles.
 */
/** Streak lengths that earn Fanfare instead of a tap. */
export const streakMilestones: readonly number[] = [7, 30, 100];
/**
 * One tap as today's dot pops into the week, or at once with reduced motion.
 * A milestone streak plays Fanfare instead.
 */
function useStreakFeedback(days: number, reduceMotion: boolean) {
  const feedback = useHapticFeedback();
  const played = useRef(false);
  useEffect(() => {
    if (played.current) return;
    const play = () => {
      played.current = true;
      feedback(streakMilestones.includes(days) ? 'milestone' : 'selection');
    };
    if (reduceMotion) {
      play();
      return;
    }
    const timer = setTimeout(play, streakTimeline.todayScale.start);
    return () => clearTimeout(timer);
  }, [days, reduceMotion, feedback]);
}
export function StreakView({
  days,
  week,
  onContinue,
}: {
  days: number;
  week: WeekDay[] | null;
  onContinue: () => void;
}) {
  const { colors } = useTheme();
  // Fixtures and tests outside the motion provider stay still.
  const reduceMotion = useContext(MotionContext)?.reduceMotion ?? true;
  const { width, fontScale } = useWindowDimensions();
  const scale = Math.min(width, layout.maxContentWidth) / frame.width;
  const textScale = scale * Math.max(1, fontScale);

  const [clock] = useState(
    () => new Animated.Value(reduceMotion ? streakMotionEnd : 0),
  );

  useEffect(() => {
    if (reduceMotion) {
      clock.setValue(streakMotionEnd);
      return;
    }
    clock.setValue(0);
    const show = Animated.timing(clock, {
      toValue: streakMotionEnd,
      duration: streakMotionEnd,
      easing: Easing.linear,
      useNativeDriver,
    });
    show.start();
    return () => show.stop();
  }, [clock, reduceMotion]);

  useStreakFeedback(days, reduceMotion);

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
    <SafeAreaView
      testID="streak-surface"
      style={[styles.safe, { backgroundColor: colors.background }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <Ground />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View
          testID="streak-content"
          style={[styles.content, { paddingHorizontal: 18 * scale }]}
        >
          <View
            style={[styles.art, { height: titleTop * scale }]}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <FlameStage clock={clock} running={!reduceMotion} scale={scale} />
          </View>
          <Animated.View
            testID="streak-title"
            style={[
              styles.copy,
              { paddingHorizontal: 6 * scale },
              rise(streakTimeline.title, streakRise.title),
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
              {`Day ${days} of your streak`}
            </Text>
          </Animated.View>
          <Animated.View
            testID="streak-week"
            style={[
              styles.week,
              { marginTop: 22 * scale, minHeight: 52 * textScale },
              rise(streakTimeline.week, streakRise.week),
            ]}
          >
            {week ? (
              <StreakWeek
                days={week}
                clock={clock}
                scale={scale}
                textScale={textScale}
              />
            ) : null}
          </Animated.View>
          <View style={styles.spacer} />
          <Animated.View
            testID="streak-action"
            style={[
              styles.action,
              { paddingHorizontal: 2 * scale, paddingBottom: 10 * scale },
              rise(streakTimeline.action, streakRise.action),
            ]}
          >
            <CelebrationButton label="Continue" onPress={onContinue} />
            <Text
              style={[
                styles.note,
                {
                  color: colors.supportingText,
                  marginTop: 10 * scale,
                  fontSize: 13 * scale,
                  lineHeight: 18.85 * textScale,
                },
              ]}
            >
              {days === 1
                ? 'You started a streak.\nFinish an opener each day to keep it going.'
                : 'You are keeping your streak alive.\nFinish an opener each day to keep it going.'}
            </Text>
          </Animated.View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * The flame and the particles it sheds. Only this part redraws each frame,
 * because a morphing path and particles are beyond what `Animated` can drive.
 */
function FlameStage({
  clock,
  running,
  scale,
}: {
  clock: Animated.Value;
  running: boolean;
  scale: number;
}) {
  const { appearance } = useTheme();
  const art = flameArt[appearance];
  const flameId = useSvgId('streak-screen-flame');
  const coreId = useSvgId('streak-screen-flame-core');
  const t = useFrameClock(streakMotionEnd, running);
  const shape = flameShape(t);
  const flameWidth = flame.width * scale;
  const flameHeight = flame.height * scale;
  const moving = running && t < streakMotionEnd;
  return (
    <>
      <Animated.View
        testID="streak-flame"
        style={{
          position: 'absolute',
          left: '50%',
          marginLeft: -flameWidth / 2,
          top: flame.top * scale,
          width: flameWidth,
          height: flameHeight,
          transformOrigin: flameOrigin,
          opacity: along(clock, streakTimeline.flameOpacity),
          transform: [{ scale: along(clock, streakTimeline.flameScale) }],
        }}
      >
        <Svg
          width={flameWidth}
          height={flameHeight}
          viewBox={flame.viewBox}
          style={styles.overflow}
        >
          <Defs>
            <LinearGradient id={flameId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" {...stopPaint(art.top)} />
              <Stop offset="0.5" {...stopPaint(art.mid)} />
              <Stop offset="1" {...stopPaint(art.bottom)} />
            </LinearGradient>
            <LinearGradient id={coreId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" {...stopPaint(art.bottom)} />
              <Stop offset="1" {...stopPaint(art.core)} />
            </LinearGradient>
          </Defs>
          <Path
            testID="streak-flame-outer"
            d={shape.outer}
            fill={`url(#${flameId})`}
          />
          <Path d={shape.core} fill={`url(#${coreId})`} />
        </Svg>
      </Animated.View>
      {moving ? <Particles t={t} art={art} scale={scale} /> : null}
    </>
  );
}

function Particles({
  t,
  art,
  scale,
}: {
  t: number;
  art: FlameArt;
  scale: number;
}) {
  return (
    <Svg
      testID="streak-particles"
      width={frame.width * scale}
      height={particleHeight * scale}
      viewBox={`0 0 ${frame.width} ${particleHeight}`}
      style={[styles.particles, { marginLeft: (-frame.width / 2) * scale }]}
    >
      {embers.map((ember, index) => {
        const at = ember.at(t);
        return at ? (
          <Circle
            key={`ember-${index}`}
            cx={at.x}
            cy={at.y}
            r={ember.radius}
            fill={art.ember}
            opacity={at.opacity}
          />
        ) : null;
      })}
      {sparks.map((spark, index) => (
        <SparkShape key={index} spark={spark} t={t} art={art} />
      ))}
    </Svg>
  );
}

const polygon = (sides: number, radius: number) =>
  `M${Array.from({ length: sides }, (_, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / sides;
    return `${(Math.cos(angle) * radius).toFixed(2)},${(Math.sin(angle) * radius).toFixed(2)}`;
  }).join('L')}Z`;
const toDegrees = (radians: number) => (radians * 180) / Math.PI;

function SparkShape({
  spark,
  t,
  art,
}: {
  spark: Spark;
  t: number;
  art: FlameArt;
}) {
  const at = spark.at(t);
  if (!at) return null;
  // Spark positions are relative to where the burst leaves the flame.
  const x = sparkOrigin.x + at.x;
  const y = sparkOrigin.y + at.y;
  const place = `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${toDegrees(at.angle).toFixed(1)})`;
  switch (spark.kind) {
    case 'streak': {
      // A capsule along its own path that shrinks to nothing.
      const length = 30 * spark.size * Math.pow(at.left, 0.8);
      const thickness = 5 * spark.size * (0.5 + 0.5 * at.left);
      return (
        <Rect
          transform={place}
          x={-length}
          y={-thickness / 2}
          width={length}
          height={thickness}
          rx={thickness / 2}
          fill={art.sparks[0]}
          opacity={at.opacity}
        />
      );
    }
    case 'pent':
    case 'tri':
      return (
        <Path
          transform={place}
          d={polygon(
            spark.kind === 'pent' ? 5 : 3,
            (spark.kind === 'pent' ? 4.6 : 4.4) * spark.size * at.pop,
          )}
          fill={art.sparks[1 + (spark.color % 3)] ?? art.sparks[1]}
          opacity={at.opacity}
        />
      );
    case 'dot':
      return (
        <Circle
          cx={x}
          cy={y}
          r={3.2 * spark.size * at.pop}
          fill={art.sparks[spark.color % 4] ?? art.sparks[0]}
          opacity={at.opacity}
        />
      );
  }
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center' },
  content: { flexGrow: 1, width: '100%', maxWidth: 420, alignItems: 'center' },
  art: { width: '100%', zIndex: 1 },
  overflow: { overflow: 'visible' },
  particles: { position: 'absolute', left: '50%', top: 0 },
  copy: { width: '100%', alignItems: 'center' },
  heading: {
    width: '100%',
    fontFamily: fontFamilies.display,
    fontWeight: '700',
    textAlign: 'center',
  },
  week: { width: '100%' },
  spacer: { flexGrow: 1, minHeight: 24 },
  action: { width: '100%' },
  note: {
    width: '100%',
    fontFamily: fontFamilies.regular,
    fontWeight: '400',
    textAlign: 'center',
  },
});
