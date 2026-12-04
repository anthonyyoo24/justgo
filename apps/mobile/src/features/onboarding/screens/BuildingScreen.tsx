import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import { ScaledText } from '../../../components/typography/ScaledText';
import { useReduceMotion } from '../../../platform/motion/motion';
import { stopPaint } from '../../../theme/stop-paint';
import { fontFamilies } from '../../../theme/tokens';
import { loaderDuration } from '../components/LoaderScreen';
import { OnboardingScaffold } from '../components/OnboardingScaffold';
import {
  displayFont,
  onboardingColors,
  useBoardInsets,
} from '../components/onboarding-style';
import { useOnboarding } from '../OnboardingProvider';
import { firstName, firstReminder, planPace, venueNames } from '../plan';
import { formatReminderTime } from './ReminderTimesScreen';

/** How long the ring takes to count from 0 to 100%. */
export const buildDuration = 3000;
/** How long the full ring stays before the plan opens. */
const doneHold = 500;

const ringSize = 132;
const ringRadius = 60;
const ringLength = 2 * Math.PI * ringRadius;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const glow = 'rgba(252, 225, 203, 0.18)';

/** The board's 510×420 peach fade behind the ring. */
function Glow() {
  const board = useBoardInsets();
  return (
    <Svg
      aria-hidden
      pointerEvents="none"
      width={510}
      height={420}
      viewBox="0 0 510 420"
      style={[styles.glow, { top: board.top(120) }]}
    >
      <Defs>
        <RadialGradient id="building-glow" cx="50%" cy="50%" r="50%">
          <Stop offset={0} {...stopPaint(glow)} />
          <Stop offset={1} {...stopPaint(glow, 0)} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={255} cy={210} rx={255} ry={210} fill="url(#building-glow)" />
    </Svg>
  );
}

function Check() {
  return (
    <View style={styles.check}>
      <Svg
        width={14}
        height={14}
        viewBox="0 0 24 24"
        fill="none"
        stroke={onboardingColors.onPeach}
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d="M5 12.5l4.5 4.5L19 7.5" />
      </Svg>
    </View>
  );
}

function Working() {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Circle
        cx={12}
        cy={12}
        r={9.5}
        fill="none"
        stroke={onboardingColors.track}
        strokeWidth={2.5}
      />
      <Path
        d="M12 2.5a9.5 9.5 0 0 1 9.5 9.5"
        fill="none"
        stroke={onboardingColors.peach}
        strokeWidth={2.5}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/**
 * JG 42: a ring counts to 100% while the plan's steps tick off, then the plan
 * opens by itself. It has no Back, and Back from the plan skips it (the step
 * is `auto`). Under Reduce Motion it stands still at 100%.
 */
export function BuildingScreen() {
  const { answers, next } = useOnboarding();
  const reduceMotion = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(reduceMotion ? 100 : 0));
  const [counted, setCounted] = useState(0);
  // Under Reduce Motion the ring stands still at 100%.
  const percent = reduceMotion ? 100 : counted;

  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(100);
      const timer = setTimeout(next, loaderDuration);
      return () => clearTimeout(timer);
    }
    const listener = progress.addListener(({ value }) => {
      setCounted(Math.round(value));
    });
    const animation = Animated.timing(progress, {
      toValue: 100,
      duration: buildDuration,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: false,
    });
    animation.start();
    const timer = setTimeout(next, buildDuration + doneHold);
    return () => {
      animation.stop();
      progress.removeListener(listener);
      clearTimeout(timer);
    };
  }, [reduceMotion, progress, next]);

  const name = firstName(answers);
  const places = venueNames(answers);
  const reminder = firstReminder(answers);
  const items = [
    `Picked ${planPace(answers).week} challenges for week one`,
    ...(reminder
      ? [`Set your reminder for ${formatReminderTime(reminder)}`]
      : []),
    'Saving your letter',
  ];
  // Each line ticks once the ring passes its share; the next one is working.
  const doneCount = Math.floor((percent / 100) * items.length);

  return (
    <OnboardingScaffold contentTop={200}>
      <Glow />
      <View
        style={styles.ringBox}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Building your plan"
        // aria values, which React Native Web also reads, unlike
        // accessibilityValue.
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <Svg
          width={ringSize}
          height={ringSize}
          viewBox={`0 0 ${ringSize} ${ringSize}`}
          style={StyleSheet.absoluteFill}
        >
          <Circle
            cx={66}
            cy={66}
            r={ringRadius}
            fill="none"
            stroke={onboardingColors.track}
            strokeWidth={7}
          />
          <AnimatedCircle
            cx={66}
            cy={66}
            r={ringRadius}
            fill="none"
            stroke={onboardingColors.peach}
            strokeWidth={7}
            strokeLinecap="round"
            strokeDasharray={ringLength}
            strokeDashoffset={progress.interpolate({
              inputRange: [0, 100],
              outputRange: [ringLength, 0],
            })}
            transform="rotate(-90 66 66)"
          />
        </Svg>
        {/* The board centres the digits alone, 4pt left, and hangs the % off
            their right edge, so the number never shifts as it counts. */}
        <View aria-hidden style={styles.digits}>
          <ScaledText style={styles.percent}>{percent}</ScaledText>
          <ScaledText
            numberOfLines={1}
            style={[styles.percent, styles.percentSign]}
          >
            %
          </ScaledText>
        </View>
      </View>
      <ScaledText accessibilityRole="header" style={styles.title}>
        {name ? `Shuffling your deck, ${name}` : 'Shuffling your deck'}
      </ScaledText>
      <ScaledText style={styles.subtitle}>
        {places ? `${places}, easy ones first.` : 'Easy ones first.'}
      </ScaledText>
      <View style={styles.list}>
        {items.map((item, index) => {
          const done = index < doneCount;
          return (
            <View
              key={item}
              style={styles.item}
              accessible
              accessibilityLabel={done ? `${item}, done` : item}
            >
              {done ? (
                <Check />
              ) : index === doneCount ? (
                <Working />
              ) : (
                <View style={styles.pending} />
              )}
              <ScaledText
                style={[styles.itemText, !done && styles.itemWaiting]}
              >
                {item}
              </ScaledText>
            </View>
          );
        })}
      </View>
    </OnboardingScaffold>
  );
}

const styles = StyleSheet.create({
  // Absolute children measure from the scroll content's edge, not its padding.
  glow: { position: 'absolute', left: -60 },
  ringBox: {
    alignSelf: 'center',
    width: ringSize,
    height: ringSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digits: { left: -4 },
  percent: {
    ...displayFont,
    fontSize: 30,
    lineHeight: 30,
    color: onboardingColors.text,
  },
  percentSign: { position: 'absolute', left: '100%', top: 0 },
  title: {
    ...displayFont,
    marginTop: 36,
    marginHorizontal: -8,
    fontSize: 26,
    lineHeight: 32.76,
    letterSpacing: -0.3,
    textAlign: 'center',
    color: onboardingColors.text,
  },
  subtitle: {
    marginTop: 10,
    fontFamily: fontFamilies.medium,
    fontSize: 15,
    lineHeight: 21.75,
    textAlign: 'center',
    color: onboardingColors.muted,
  },
  // Under the board's two-line title, the list starts at its top 490.
  list: { marginTop: 25, marginLeft: 20, marginRight: 4, gap: 20 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  check: {
    width: 24,
    height: 24,
    borderRadius: 999,
    backgroundColor: onboardingColors.peach,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pending: {
    width: 24,
    height: 24,
    borderRadius: 999,
    borderWidth: 2.5,
    borderColor: onboardingColors.track,
  },
  itemText: {
    flex: 1,
    fontFamily: fontFamilies.medium,
    fontSize: 16,
    lineHeight: 21.6,
    color: onboardingColors.text,
  },
  itemWaiting: { color: 'rgba(249, 239, 232, 0.80)' },
});
