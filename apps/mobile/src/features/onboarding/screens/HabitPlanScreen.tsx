import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ScaledText } from '../../../components/typography/ScaledText';
import { fontFamilies } from '../../../theme/tokens';
import { ContinueButton } from '../components/ContinueButton';
import { FadeUp } from '../components/FadeUp';
import { OnboardingScaffold } from '../components/OnboardingScaffold';
import {
  balancedLines,
  displayFont,
  onboardingColors,
} from '../components/onboarding-style';
import { useOnboarding } from '../OnboardingProvider';
import {
  firstName,
  habitDay,
  longDate,
  planPace,
  startWith,
  venueChoices,
  venueNames,
} from '../plan';

function Tile({
  label,
  value,
  delay,
}: {
  label: string;
  value: string;
  delay: number;
}) {
  return (
    <FadeUp delay={delay} style={styles.tile}>
      <View accessible accessibilityLabel={`${label}: ${value}`}>
        <ScaledText style={styles.tileLabel}>{label}</ScaledText>
        <ScaledText style={styles.tileValue}>{value}</ScaledText>
      </View>
    </FadeUp>
  );
}

function Step({ title, detail }: { title: string; detail: string }) {
  return (
    <View
      style={styles.step}
      accessible
      accessibilityLabel={`${title}. ${detail}`}
    >
      <View style={styles.stepCheck}>
        <Svg
          width={13}
          height={13}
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
      <View style={styles.stepText}>
        <ScaledText style={styles.stepTitle}>{title}</ScaledText>
        <ScaledText style={styles.stepDetail}>{detail}</ScaledText>
      </View>
    </View>
  );
}

/**
 * JG 43: the date the habit lands, 60 days from the commitment, with the
 * plan that gets there. Start my plan finishes the flow.
 */
export function HabitPlanScreen() {
  const { answers, now, next } = useOnboarding();
  const [day] = useState(() => habitDay(answers, now()));
  const name = firstName(answers);
  const choices = venueChoices(answers);
  const lead = 'you’ll have a consistent approaching habit by';
  return (
    <OnboardingScaffold
      wide
      contentTop={128}
      footer={<ContinueButton label="Start my plan" onPress={next} />}
    >
      {/* The board balances the title's lines, which the scaffold's title
          does not, so this screen sets its own. */}
      <ScaledText
        accessibilityRole="header"
        lineBreakStrategyIOS="push-out"
        style={[styles.title, balancedLines]}
      >
        {name ? `${name}, ${lead}` : `Y${lead.slice(1)}`}
      </ScaledText>
      <FadeUp delay={300} style={styles.pillRow}>
        <View style={styles.pill}>
          <ScaledText style={styles.pillText}>{longDate(day)}</ScaledText>
        </View>
      </FadeUp>
      <View style={styles.tiles}>
        <Tile
          label="Your places"
          value={venueNames(answers) ?? 'Anywhere'}
          delay={400}
        />
        <Tile label="Start with" value={startWith(answers)} delay={550} />
      </View>
      <View
        style={styles.month}
        accessible
        accessibilityLabel={`${planPace(answers).month} hellos in your first month`}
      >
        <ScaledText style={styles.monthCount}>
          {planPace(answers).month}
        </ScaledText>
        <ScaledText style={styles.monthText}>
          hellos in your first month
        </ScaledText>
      </View>
      <View style={styles.steps}>
        <ScaledText accessibilityRole="header" style={styles.stepsHeading}>
          How we’ll get you there:
        </ScaledText>
        <Step
          title="A challenge a day, for your places"
          detail={
            choices
              ? `Swipe to pick one for the ${choices}.`
              : 'Swipe to pick one for where you go.'
          }
        />
        <Step
          title="Small enough to do today"
          detail="One line is enough. No scripts to memorize."
        />
        <Step
          title="Your history, day by day"
          detail="Note how each hello felt and watch it add up."
        />
      </View>
    </OnboardingScaffold>
  );
}

const text = onboardingColors.text;
const card = {
  borderRadius: 12,
  borderWidth: 1.5,
  borderColor: onboardingColors.rowBorder,
  backgroundColor: onboardingColors.rowFill,
  boxShadow: `0 3px 0 ${onboardingColors.rowLip}`,
} as const;

const styles = StyleSheet.create({
  title: {
    ...displayFont,
    marginHorizontal: 18,
    fontSize: 22,
    lineHeight: 28.6,
    letterSpacing: -0.2,
    textAlign: 'center',
    color: text,
  },
  pillRow: { marginTop: 14, alignItems: 'center' },
  pill: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: onboardingColors.peach,
    boxShadow: `0 3px 0 ${onboardingColors.peachLip}`,
  },
  pillText: {
    fontFamily: fontFamilies.bold,
    fontSize: 17,
    lineHeight: 17,
    color: onboardingColors.onPeach,
  },
  // The board's tiles start at top 272, 7pt under the 37pt date pill.
  tiles: { marginTop: 7, flexDirection: 'row', gap: 8 },
  tile: {
    ...card,
    flex: 1,
    minWidth: 0,
    paddingVertical: 12,
    paddingHorizontal: 11,
  },
  tileLabel: {
    fontFamily: fontFamilies.semibold,
    fontSize: 10.5,
    lineHeight: 10.5,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: onboardingColors.muted,
  },
  tileValue: {
    marginTop: 7,
    fontFamily: fontFamilies.semibold,
    fontSize: 13.5,
    lineHeight: 17.55,
    color: text,
  },
  month: {
    ...card,
    marginTop: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  monthCount: {
    fontFamily: fontFamilies.bold,
    fontSize: 28,
    lineHeight: 28,
    color: onboardingColors.peach,
  },
  monthText: {
    flex: 1,
    fontFamily: fontFamilies.semibold,
    fontSize: 15,
    lineHeight: 19.5,
    color: text,
  },
  // The board leaves 30pt between the hellos card and this list.
  steps: { marginTop: 30, marginHorizontal: 6, gap: 14 },
  stepsHeading: {
    ...displayFont,
    fontSize: 16,
    lineHeight: 19.2,
    color: text,
  },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  stepCheck: {
    marginTop: 1,
    width: 22,
    height: 22,
    borderRadius: 999,
    backgroundColor: onboardingColors.peach,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { flex: 1, gap: 3 },
  stepTitle: {
    fontFamily: fontFamilies.semibold,
    fontSize: 15,
    lineHeight: 19.5,
    color: text,
  },
  stepDetail: {
    fontFamily: fontFamilies.medium,
    fontSize: 13.5,
    lineHeight: 18.9,
    color: onboardingColors.muted,
  },
});
