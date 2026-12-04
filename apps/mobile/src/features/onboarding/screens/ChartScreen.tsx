import { useEffect, useId, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  FeGaussianBlur,
  Filter,
  G,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
  TSpan,
} from 'react-native-svg';
import { ScaledText } from '../../../components/typography/ScaledText';
import { useReduceMotion } from '../../../platform/motion/motion';
import { stopPaint } from '../../../theme/stop-paint';
import { fontFamilies } from '../../../theme/tokens';
import { ContinueButton } from '../components/ContinueButton';
import { OnboardingScaffold } from '../components/OnboardingScaffold';
import { displayFont, onboardingColors } from '../components/onboarding-style';
import { useOnboarding } from '../OnboardingProvider';

const AnimatedRect = Animated.createAnimatedComponent(Rect);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// The board's chart, on its 350×270 grid.
const up =
  'M56 170 C 78 168, 88 150, 104 154 S 128 166, 146 146 S 172 116, 192 126 S 222 134, 240 108 S 276 88, 300 70';
const down =
  'M56 170 C 76 166, 90 190, 108 186 S 132 172, 150 188 S 180 214, 198 206 S 222 214, 230 212';
const grid = [60, 105, 150, 195];
const gridColor = 'rgba(249, 239, 232, 0.22)';
const blue = '#5B6CF5';
const green = '#45D96B';
const coral = '#FF7B5C';
/** CSS `ease`, which the board's keyframes use. */
const ease = Easing.bezier(0.25, 0.1, 0.25, 1);

/** 0 → 1 after `delay` ms over `duration` ms, or 1 at once under Reduce Motion. */
function useProgress(delay: number, duration: number) {
  const reduceMotion = useReduceMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (reduceMotion) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withDelay(
      delay,
      withTiming(1, { duration, easing: ease }),
    );
    return () => cancelAnimation(progress);
  }, [reduceMotion, delay, duration, progress]);
  return progress;
}

/**
 * The board's `draw` keyframe. Each line only moves right, so revealing it
 * left to right draws it as the board does.
 */
function Reveal({
  id,
  progress,
}: {
  id: string;
  progress: SharedValue<number>;
}) {
  const props = useAnimatedProps(() => ({ width: 30 + progress.value * 290 }));
  return (
    <ClipPath id={id}>
      <AnimatedRect x={30} y={0} height={270} animatedProps={props} />
    </ClipPath>
  );
}

/** The board's `pop` keyframe: from 40% to 108% and back to full size. */
function popScale(progress: number) {
  'worklet';
  return progress < 0.7
    ? 0.4 + (0.68 * progress) / 0.7
    : 1.08 - (0.08 * (progress - 0.7)) / 0.3;
}

function EndDot({
  x,
  y,
  halo,
  radius,
  stroke,
  color,
  progress,
}: {
  x: number;
  y: number;
  halo: { r: number; opacity: number };
  radius: number;
  stroke: number;
  color: string;
  progress: SharedValue<number>;
}) {
  const haloProps = useAnimatedProps(() => ({
    r: halo.r * popScale(progress.value),
    opacity: halo.opacity * Math.min(1, progress.value / 0.7),
  }));
  const dotProps = useAnimatedProps(() => ({
    r: radius * popScale(progress.value),
    opacity: Math.min(1, progress.value / 0.7),
  }));
  return (
    <>
      <AnimatedCircle cx={x} cy={y} fill={color} animatedProps={haloProps} />
      <AnimatedCircle
        cx={x}
        cy={y}
        fill={color}
        stroke="#FFFFFF"
        strokeWidth={stroke}
        animatedProps={dotProps}
      />
    </>
  );
}

/**
 * The board's `up` keyframe for a tag: it fades in and rises 12pt. The tag
 * draws in its own Svg over the chart, on the same 350×270 grid, so a View's
 * transform lifts it on web and native alike. An animated group transform
 * inside the chart reaches the web DOM as an unknown `translateY` prop.
 */
function RisingTag({
  progress,
  scale,
  ...tag
}: TagProps & {
  progress: SharedValue<number>;
  /** The chart's width over the board's 350. */
  scale: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 12 * scale.value }],
  }));
  return (
    <Animated.View
      testID={`chart-tag-${tag.label}`}
      style={[StyleSheet.absoluteFill, style]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 350 270">
        <Tag {...tag} />
      </Svg>
    </Animated.View>
  );
}

type TagProps = {
  x: number;
  y: number;
  width: number;
  fill: string;
  ink: string;
  label: string;
};

function Tag({ x, y, width, fill, ink, label }: TagProps) {
  return (
    <>
      <Rect x={x} y={y} width={width} height={28} rx={9} fill={fill} />
      <SvgText
        x={x + width / 2}
        y={y + 18}
        textAnchor="middle"
        fontFamily={fontFamilies.bold}
        fontSize={11.5}
        fontWeight="700"
        fill={ink}
      >
        {label}
      </SvgText>
    </>
  );
}

function HabitChart() {
  const id = useId().replace(/:/g, '');
  const drawUp = useProgress(300, 1800);
  const drawDown = useProgress(300, 1400);
  const popDown = useProgress(1600, 500);
  const popUp = useProgress(2000, 500);
  const tagDown = useProgress(1800, 500);
  const tagUp = useProgress(2200, 500);
  const scale = useSharedValue(1);
  return (
    <View
      onLayout={(event) => {
        scale.value = event.nativeEvent.layout.width / 350;
      }}
      accessible
      accessibilityRole="image"
      accessibilityLabel="How good your game becomes over time. Using JustGO, it climbs from today to day 60. By yourself, it dips."
      style={styles.chart}
    >
      <Svg width="100%" height="100%" viewBox="0 0 350 270">
        <Defs>
          <LinearGradient
            id={`${id}-up`}
            gradientUnits="userSpaceOnUse"
            x1={56}
            y1={0}
            x2={300}
            y2={0}
          >
            <Stop offset={0} {...stopPaint(blue)} />
            <Stop offset={0.5} {...stopPaint('#2BAA9A')} />
            <Stop offset={1} {...stopPaint(green)} />
          </LinearGradient>
          <LinearGradient
            id={`${id}-down`}
            gradientUnits="userSpaceOnUse"
            x1={56}
            y1={0}
            x2={230}
            y2={0}
          >
            <Stop offset={0} {...stopPaint(blue)} />
            <Stop offset={0.45} {...stopPaint('#9A72C4')} />
            <Stop offset={1} {...stopPaint(coral)} />
          </LinearGradient>
          <Filter
            id={`${id}-glow`}
            x="-20%"
            y="-40%"
            width="140%"
            height="180%"
          >
            <FeGaussianBlur stdDeviation={4} />
          </Filter>
          <Reveal id={`${id}-up-clip`} progress={drawUp} />
          <Reveal id={`${id}-down-clip`} progress={drawDown} />
        </Defs>
        {grid.map((y) => (
          <Line
            key={y}
            x1={30}
            x2={330}
            y1={y}
            y2={y}
            stroke={gridColor}
            strokeDasharray="3 5"
          />
        ))}
        <SvgText
          x={30}
          y={28}
          fontFamily={fontFamilies.semibold}
          fontSize={12}
          fontWeight="600"
          fill={onboardingColors.muted}
        >
          <TSpan x={30}>How good your game</TSpan>
          <TSpan x={30} dy={16}>
            becomes over time
          </TSpan>
        </SvgText>
        <Line
          x1={56}
          x2={56}
          y1={170}
          y2={236}
          stroke="rgba(122, 138, 255, 0.7)"
          strokeDasharray="4 4"
        />
        <Line
          x1={300}
          x2={300}
          y1={74}
          y2={236}
          stroke={green}
          strokeOpacity={0.7}
          strokeDasharray="4 4"
        />
        <G clipPath={`url(#${id}-up-clip)`}>
          <Path
            d={up}
            fill="none"
            stroke={`url(#${id}-up)`}
            strokeWidth={10}
            strokeLinecap="round"
            opacity={0.45}
            filter={`url(#${id}-glow)`}
          />
          <Path
            d={up}
            fill="none"
            stroke={`url(#${id}-up)`}
            strokeWidth={4}
            strokeLinecap="round"
          />
        </G>
        <G clipPath={`url(#${id}-down-clip)`}>
          <Path
            d={down}
            fill="none"
            stroke={`url(#${id}-down)`}
            strokeWidth={9}
            strokeLinecap="round"
            opacity={0.3}
            filter={`url(#${id}-glow)`}
          />
          <Path
            d={down}
            fill="none"
            stroke={`url(#${id}-down)`}
            strokeWidth={4}
            strokeLinecap="round"
          />
        </G>
        <Circle cx={56} cy={170} r={15} fill={blue} opacity={0.25} />
        <Circle
          cx={56}
          cy={170}
          r={8}
          fill={blue}
          stroke="#FFFFFF"
          strokeWidth={3}
        />
        <EndDot
          x={300}
          y={70}
          halo={{ r: 16, opacity: 0.28 }}
          radius={8}
          stroke={3}
          color={green}
          progress={popUp}
        />
        <EndDot
          x={230}
          y={212}
          halo={{ r: 14, opacity: 0.25 }}
          radius={7}
          stroke={2.5}
          color={coral}
          progress={popDown}
        />
        <Line
          x1={30}
          x2={330}
          y1={238}
          y2={238}
          stroke="rgba(249, 239, 232, 0.32)"
          strokeWidth={1.5}
        />
        <SvgText
          x={56}
          y={256}
          textAnchor="middle"
          fontFamily={fontFamilies.bold}
          fontSize={12}
          fontWeight="700"
          letterSpacing={1}
          fill="#7A8AFF"
        >
          TODAY
        </SvgText>
        <SvgText
          x={300}
          y={256}
          textAnchor="middle"
          fontFamily={fontFamilies.bold}
          fontSize={12}
          fontWeight="700"
          letterSpacing={1}
          fill="#4CD964"
        >
          DAY 60
        </SvgText>
      </Svg>
      {/* Nothing the chart draws after the tags reaches their boxes, so
          drawing them over the chart keeps the board's stacking. */}
      <RisingTag
        progress={tagUp}
        scale={scale}
        x={236}
        y={24}
        width={104}
        fill={green}
        ink="#0F3D1F"
        label="Using JustGO"
      />
      <RisingTag
        progress={tagDown}
        scale={scale}
        x={188}
        y={167}
        width={84}
        fill={coral}
        ink="#111111"
        label="By yourself"
      />
    </View>
  );
}

/** A figure the board colours peach inside running text. */
function Figure({ children }: { children: ReactNode }) {
  return <Text style={styles.figure}>{children}</Text>;
}

/** The board's 30pt point chip with a 16pt peach line icon. */
function PointIcon({ children }: { children: ReactNode }) {
  return (
    <View aria-hidden style={styles.pointIcon}>
      <Svg
        width={16}
        height={16}
        viewBox="0 0 24 24"
        fill="none"
        stroke={onboardingColors.peach}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </Svg>
    </View>
  );
}

const points: readonly { icon: ReactNode; text: ReactNode }[] = [
  {
    icon: (
      <>
        <Path d="m17 2 4 4-4 4" />
        <Path d="M3 11v-1a4 4 0 0 1 4-4h14" />
        <Path d="m7 22-4-4 4-4" />
        <Path d="M21 13v1a4 4 0 0 1-4 4H3" />
      </>
    ),
    text: 'High performers tend to lean on good habits, not constant willpower.',
  },
  {
    icon: (
      <Path d="M12 12c-2-2.67-4-4-6-4a4 4 0 1 0 0 8c2 0 4-1.33 6-4Zm0 0c2 2.67 4 4 6 4a4 4 0 0 0 0-8c-2 0-4 1.33-6 4Z" />
    ),
    text: 'A formed habit tends to keep going with little effort, even as motivation fades.',
  },
  {
    icon: (
      <>
        <Rect x={3} y={4} width={18} height={18} rx={2} />
        <Path d="M16 2v4M8 2v4M3 10h18" />
      </>
    ),
    text: (
      <>
        A review of 20 studies found a daily habit took about{' '}
        <Figure>60 days</Figure> to become automatic.
      </>
    ),
  },
  {
    icon: (
      <>
        <Rect x={3} y={4} width={18} height={18} rx={2} />
        <Path d="M16 2v4M8 2v4M3 10h18M10 14l4 4M14 14l-4 4" />
      </>
    ),
    text: 'Missing one day didn’t undo the progress people had made.',
  },
  {
    icon: (
      <>
        <Path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
        <Circle cx={12} cy={10} r={3} />
      </>
    ),
    text: 'Doing it at the same place and time helps a habit form.',
  },
];

/**
 * JG 35: the 60-day chart, using JustGO against going it alone, and why a
 * daily habit gets easier.
 */
export function ChartScreen() {
  const { next } = useOnboarding();
  return (
    <OnboardingScaffold
      wide
      contentTop={100}
      footer={<ContinueButton onPress={next} />}
    >
      <HabitChart />
      <View style={styles.body}>
        <ScaledText accessibilityRole="header" style={styles.heading}>
          Everything can change in <Figure>60 days</Figure>
        </ScaledText>
        <View style={styles.points}>
          {points.map((point, index) => (
            <View key={index} style={styles.point}>
              <PointIcon>{point.icon}</PointIcon>
              <ScaledText style={styles.pointText}>{point.text}</ScaledText>
            </View>
          ))}
        </View>
        <ScaledText style={styles.source}>
          Galla & Duckworth 2015 · Lally et al. 2010 · Keller et al. 2021 ·
          Singh et al. 2024 · Gardner, Lally & Wardle 2012
        </ScaledText>
      </View>
    </OnboardingScaffold>
  );
}

const styles = StyleSheet.create({
  // The board's 350×270 chart, scaled down to fit a narrower screen.
  chart: {
    marginLeft: 2,
    width: '100%',
    maxWidth: 350,
    aspectRatio: 350 / 270,
  },
  body: { marginTop: 10, marginHorizontal: 6 },
  heading: {
    ...displayFont,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.3,
    color: onboardingColors.text,
  },
  figure: { color: onboardingColors.peach },
  points: { marginTop: 10, gap: 10 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  pointIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(252, 225, 203, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointText: {
    flex: 1,
    fontFamily: fontFamilies.medium,
    fontSize: 14,
    lineHeight: 19.3,
    color: 'rgba(249, 239, 232, 0.80)',
  },
  source: {
    marginTop: 22,
    marginHorizontal: 6,
    textAlign: 'center',
    fontFamily: fontFamilies.medium,
    fontSize: 11.5,
    lineHeight: 16,
    color: onboardingColors.muted,
  },
});
