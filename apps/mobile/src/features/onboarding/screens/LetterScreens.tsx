import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import { ScaledText } from '../../../components/typography/ScaledText';
import { useReduceMotion } from '../../../platform/motion/motion';
import { fontFamilies } from '../../../theme/tokens';
import { stopPaint } from '../../../theme/stop-paint';
import { loaderDuration } from '../components/LoaderScreen';
import { OnboardingScaffold } from '../components/OnboardingScaffold';
import { displayFont, onboardingColors } from '../components/onboarding-style';
import { useOnboarding } from '../OnboardingProvider';
import { firstName, localDay, shortDate, venuePlaces } from '../plan';

/** How long the user holds the fingerprint to commit. */
export const holdDuration = 1500;

const glow = 'rgba(252, 225, 203, 0.30)';
// The board's 58pt button; the progress ring draws 6pt outside it.
const buttonSize = 58;
const ringSize = 70;
const ringRadius = 33;
const ringInset = (ringSize - buttonSize) / 2;
const glowInset = (150 - buttonSize) / 2;
const ringLength = 2 * Math.PI * ringRadius;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * The letter from future you (JG 40 and JG 41). It is dated `day`, signed with
 * the JG 6 name (or "you"), and names the JG 36 venues.
 */
function Letter({ day }: { day: string }) {
  const { answers } = useOnboarding();
  const signature = `Future ${firstName(answers) ?? 'you'}`;
  const places = venuePlaces(answers);
  const pace =
    answers.practice === 'few-a-week'
      ? 'Give it a few hellos a week.'
      : 'Give it one hello a day.';
  return (
    <View style={styles.card}>
      <ScaledText accessibilityRole="header" style={styles.heading}>
        Hey! It’s me
      </ScaledText>
      <View style={styles.from}>
        <View aria-hidden style={styles.avatar}>
          <Svg width={15} height={15} viewBox="0 0 24 24" fill="#FCE1CB">
            <Circle cx={12} cy={7.5} r={4.5} />
            <Path d="M3.5 21.5a8.5 8.5 0 0 1 17 0Z" />
          </Svg>
        </View>
        <ScaledText style={styles.signature}>{signature}</ScaledText>
        <ScaledText style={styles.date}>{shortDate(day)}</ScaledText>
      </View>
      <View style={styles.body}>
        <ScaledText style={styles.paragraph}>
          It’s future you, writing from a year out. Today is the day you stopped
          waiting to feel ready, and it changed everything!
        </ScaledText>
        <ScaledText style={styles.paragraph}>
          {places
            ? `You say hi without rehearsing it. You’ve made friends ${places} because you committed to JustGO.`
            : 'You say hi without rehearsing it. You’ve made friends because you committed to JustGO.'}
        </ScaledText>
        <ScaledText style={styles.paragraph}>
          {pace} I promise it’s worth it.
        </ScaledText>
      </View>
      <View style={styles.rule} />
      <ScaledText style={styles.signOff}>
        See you soon,{'\n'}
        <ScaledText style={styles.signOffName}>{signature}</ScaledText>
      </ScaledText>
    </View>
  );
}

function Fingerprint() {
  return (
    <Svg
      width={44}
      height={44}
      viewBox="0 0 24 24"
      fill="none"
      stroke={onboardingColors.peach}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
      <Path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
      <Path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
      <Path d="M2 12a10 10 0 0 1 18-6" />
      <Path d="M2 16h.01" />
      <Path d="M21.8 16c.2-2 .131-5.354 0-6" />
      <Path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
      <Path d="M8.65 22c.21-.66.45-1.32.57-2" />
      <Path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
    </Svg>
  );
}

/** The board's 150pt glow, a peach radial fade behind the button. */
function Glow() {
  return (
    <Svg width={150} height={150} viewBox="0 0 150 150">
      <Defs>
        <RadialGradient id="commit-glow" cx="50%" cy="50%" r="50%">
          <Stop offset={0} {...stopPaint(glow)} />
          <Stop offset={1} {...stopPaint(glow, 0)} />
        </RadialGradient>
      </Defs>
      <Circle cx={75} cy={75} r={75} fill="url(#commit-glow)" />
    </Svg>
  );
}

/**
 * The fingerprint the user holds for `holdDuration` to commit. A ring fills
 * while they hold and empties if they let go early; the glow pulses while it
 * waits. Under Reduce Motion nothing moves: the ring shows full while held.
 * VoiceOver's activate commits at once.
 */
function HoldToCommit({ onCommit }: { onCommit: () => void }) {
  const reduceMotion = useReduceMotion();
  const [fill] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(0));
  const [holding, setHolding] = useState(false);
  const committed = useRef(false);

  useEffect(() => {
    if (reduceMotion) {
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, pulse]);

  const commit = () => {
    if (committed.current) return;
    committed.current = true;
    onCommit();
  };
  const pressIn = () => {
    setHolding(true);
    if (reduceMotion) {
      fill.setValue(1);
      return;
    }
    Animated.timing(fill, {
      toValue: 1,
      duration: holdDuration,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start();
  };
  const pressOut = () => {
    setHolding(false);
    if (committed.current) return;
    fill.stopAnimation();
    fill.setValue(0);
  };

  return (
    <View style={styles.hold}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Hold to commit"
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'activate') commit();
        }}
        delayLongPress={holdDuration}
        onLongPress={commit}
        onPressIn={pressIn}
        onPressOut={pressOut}
        style={styles.fingerprint}
      >
        <Animated.View
          aria-hidden
          pointerEvents="none"
          style={[
            styles.glow,
            {
              transform: [
                {
                  scale: pulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 1.12],
                  }),
                },
              ],
            },
          ]}
        >
          <Glow />
        </Animated.View>
        <Svg
          aria-hidden
          pointerEvents="none"
          width={ringSize}
          height={ringSize}
          style={styles.ring}
        >
          <AnimatedCircle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={ringRadius}
            fill="none"
            stroke={onboardingColors.peach}
            strokeWidth={3}
            strokeLinecap="round"
            strokeDasharray={`${ringLength} ${ringLength}`}
            strokeDashoffset={fill.interpolate({
              inputRange: [0, 1],
              outputRange: [ringLength, 0],
            })}
            transform={`rotate(-90 ${ringSize / 2} ${ringSize / 2})`}
            opacity={holding ? 1 : 0}
          />
        </Svg>
        <Fingerprint />
      </Pressable>
      <ScaledText aria-hidden style={styles.holdLabel}>
        Hold to commit
      </ScaledText>
    </View>
  );
}

/**
 * JG 40: the letter, dated today on the phone's clock. Holding the
 * fingerprint saves today as the commitment day and moves on.
 */
export function LetterScreen() {
  const { now, answer, next } = useOnboarding();
  const [today] = useState(() => localDay(now()));
  return (
    <OnboardingScaffold wide contentTop={170}>
      <Letter day={today} />
      <HoldToCommit
        onCommit={() => {
          answer('committedOn', today);
          next();
        }}
      />
    </OnboardingScaffold>
  );
}

/**
 * JG 41: the signed letter with a check and "Your journey begins". It moves
 * on by itself, and Back from the plan skips it (the step is `auto`).
 */
export function CommittedScreen() {
  const { answers, now, next } = useOnboarding();
  const reduceMotion = useReduceMotion();
  const [day] = useState(() => answers.committedOn ?? localDay(now()));
  const [pop] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  useEffect(() => {
    const timer = setTimeout(next, loaderDuration);
    return () => clearTimeout(timer);
  }, [next]);
  useEffect(() => {
    if (reduceMotion) {
      pop.setValue(1);
      return;
    }
    const animation = Animated.spring(pop, {
      toValue: 1,
      delay: 100,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, pop]);
  return (
    <OnboardingScaffold wide contentTop={170}>
      <Letter day={day} />
      <View style={styles.committed}>
        <Animated.View
          aria-hidden
          style={[styles.check, { opacity: pop, transform: [{ scale: pop }] }]}
        >
          <Svg
            width={30}
            height={30}
            viewBox="0 0 24 24"
            fill="none"
            stroke={onboardingColors.onPeach}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <Path d="M5 12.5l4.5 4.5L19 7.5" />
          </Svg>
        </Animated.View>
        <Animated.View style={{ opacity: pop }}>
          <ScaledText accessibilityRole="header" style={styles.begins}>
            Your journey begins
          </ScaledText>
        </Animated.View>
      </View>
    </OnboardingScaffold>
  );
}

const text = onboardingColors.text;

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 17,
    paddingTop: 20,
    paddingHorizontal: 18,
    paddingBottom: 18,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: onboardingColors.rowBorder,
    backgroundColor: 'rgba(249, 239, 232, 0.07)',
  },
  heading: {
    ...displayFont,
    fontSize: 29,
    lineHeight: 33.35,
    letterSpacing: -0.4,
    color: text,
  },
  from: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 26,
    height: 26,
    borderRadius: 999,
    backgroundColor: 'rgba(252, 225, 203, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  signature: {
    flex: 1,
    fontFamily: fontFamilies.semibold,
    fontSize: 16.5,
    color: text,
  },
  date: { fontFamily: fontFamilies.semibold, fontSize: 12.5, color: text },
  body: { marginTop: 18, gap: 11 },
  paragraph: {
    fontFamily: fontFamilies.regular,
    fontSize: 15,
    lineHeight: 25.5,
    color: text,
  },
  rule: {
    marginTop: 20,
    width: 56,
    height: 1,
    backgroundColor: onboardingColors.backBorder,
  },
  signOff: {
    marginTop: 16,
    fontFamily: fontFamilies.regular,
    fontSize: 15.5,
    lineHeight: 22.5,
    color: text,
  },
  // A nested ScaledText starts again from 14pt, so it repeats the size.
  signOffName: {
    fontFamily: fontFamilies.bold,
    fontSize: 15.5,
    lineHeight: 22.5,
  },
  // The board's 14pt gap sits above a 1.0 line-height label, whose glyphs
  // start 2pt higher than this label's natural line.
  hold: { marginTop: 39, alignItems: 'center', gap: 12 },
  fingerprint: {
    width: buttonSize,
    height: buttonSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: { position: 'absolute', left: -glowInset, top: -glowInset },
  ring: { position: 'absolute', left: -ringInset, top: -ringInset },
  holdLabel: {
    fontFamily: fontFamilies.medium,
    fontSize: 14.5,
    letterSpacing: 0.3,
    color: 'rgba(249, 239, 232, 0.58)',
  },
  // The board places the check at top 664, 27pt under the letter card.
  committed: { marginTop: 27, alignItems: 'center', gap: 16 },
  check: {
    width: 62,
    height: 62,
    borderRadius: 999,
    backgroundColor: onboardingColors.peach,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: `0 0 0 7px rgba(252, 225, 203, 0.14), 0 0 44px 14px rgba(252, 225, 203, 0.45)`,
  },
  begins: { ...displayFont, fontSize: 17, lineHeight: 17, color: text },
});
