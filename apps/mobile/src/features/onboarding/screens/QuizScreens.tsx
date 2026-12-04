import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Circle, Path, Rect } from 'react-native-svg';
import {
  isAnswered,
  type ChoiceKey,
  type OptionValueOf,
  type SliderKey,
} from '../answers';
import { ChoiceQuestion } from '../components/ChoiceList';
import { ContinueButton } from '../components/ContinueButton';
import { IconChip } from '../components/IconChip';
import { OnboardingScaffold } from '../components/OnboardingScaffold';
import { useBoardInsets } from '../components/onboarding-style';
import { SliderQuestion } from '../components/SliderQuestion';
import { useOnboarding } from '../OnboardingProvider';

/*
 * The quiz (JG 17–29): four sliders and nine single-choice cards. Each screen
 * is its board's question over a shared question component, so the copy and
 * the icons are all that differ.
 */

const tints = {
  red: '#E06A5A',
  yellow: '#E8B84A',
  blue: '#6FA0E0',
  sky: '#6FA8DC',
  purple: '#9C8AD9',
  orange: '#E8955A',
  green: '#5DBB89',
  date: '#5FB98A',
  slate: '#8C9AAD',
} as const;

const calendar = (
  <>
    <Rect x="3.5" y="5" width="17" height="15" rx="3" />
    <Path d="M3.5 10h17M8 3v4M16 3v4" />
  </>
);
const clock = (
  <>
    <Circle cx="12" cy="12" r="9" />
    <Path d="M12 7v5l3 2" />
  </>
);
const bubble = <Path d="M4 5h16v11H10l-5 4v-4H4z" />;
const dots = (
  <>
    {bubble}
    <Path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" />
  </>
);
const phone = (
  <>
    <Rect x="7" y="2.5" width="10" height="19" rx="2.5" />
    <Path d="M11 18h2" />
  </>
);
const ring = (mark: string) => (
  <>
    <Circle cx="12" cy="12" r="9" />
    <Path d={mark} />
  </>
);
const frequency = {
  yes: ring('M8 12.5l3 3 5-6'),
  half: ring('M12 3v18'),
  low: ring('M8 12h8'),
  no: ring('M5.6 5.6l12.8 12.8'),
};

/** s23's signal bars: the first `filled` bars solid, the rest outlined. */
function bars(tint: string, filled: number) {
  return [17, 13, 9, 5].map((y, index) =>
    index < filled ? (
      <Rect
        key={y}
        x={3 + index * 5}
        y={y}
        width="3.4"
        height={21 - y}
        rx="1.2"
        fill={tint}
        stroke="none"
      />
    ) : (
      <Rect
        key={y}
        x={3 + index * 5}
        y={y}
        width="3.4"
        height={21 - y}
        rx="1.2"
        fill="none"
        strokeWidth={1.3}
        opacity={0.45}
      />
    ),
  );
}

function chip(tint: string, paths: ReactNode) {
  return <IconChip tint={tint}>{paths}</IconChip>;
}

function ChoiceScreen<K extends ChoiceKey>({
  title,
  answerKey,
  icons,
}: {
  title: string;
  answerKey: K;
  icons: Readonly<Record<OptionValueOf<K>, ReactNode>>;
}) {
  const { answers, next } = useOnboarding();
  return (
    <OnboardingScaffold
      title={title}
      footer={
        <ContinueButton
          disabled={!isAnswered(answers, answerKey)}
          onPress={next}
        />
      }
    >
      <View style={styles.choices}>
        <ChoiceQuestion answerKey={answerKey} icons={icons} />
      </View>
    </OnboardingScaffold>
  );
}

function SliderScreen({
  title,
  answerKey,
  compact = false,
}: {
  title: string;
  answerKey: SliderKey;
  /** s14, s18 and s19 draw the compact slider at a fixed top of 315. */
  compact?: boolean;
}) {
  const { answers, next } = useOnboarding();
  const board = useBoardInsets();
  // Where the subtitle ends, measured so the compact slider lands at 315.
  const [textEnd, setTextEnd] = useState<number | null>(null);
  const gap = compact
    ? Math.max(
        compactMinimumGap,
        textEnd === null ? 0 : board.top(compactSliderTop) - textEnd,
      )
    : regularGap;
  return (
    <OnboardingScaffold
      title={title}
      subtitle="Slide to choose your answer."
      footer={
        <ContinueButton
          disabled={!isAnswered(answers, answerKey)}
          onPress={next}
        />
      }
    >
      <View
        testID="onboarding-slider-text-end"
        onLayout={(event) => setTextEnd(event.nativeEvent.layout.y)}
      />
      <View testID="onboarding-slider-box" style={{ marginTop: gap }}>
        <SliderQuestion
          answerKey={answerKey}
          accessibilityLabel={title}
          compact={compact}
        />
      </View>
    </OnboardingScaffold>
  );
}

/** JG 17 (s13). */
export function RechargeScreen() {
  return <SliderScreen title="How do you recharge?" answerKey="recharge" />;
}

/** JG 18 (s14). */
export function AnxietyScreen() {
  return (
    <SliderScreen
      title="How would you rate your approach anxiety?"
      answerKey="approachAnxiety"
      compact
    />
  );
}

/** JG 20 (s22). "None yet" skips the questions about approaching. */
export function ApproachCountScreen() {
  return (
    <ChoiceScreen
      title="How many women have you approached in your lifetime?"
      answerKey="approachCount"
      icons={{
        'none-yet': chip(tints.red, calendar),
        '1-5': chip(tints.yellow, calendar),
        '6-20': chip(tints.blue, calendar),
        '21-50': chip(tints.purple, calendar),
        '51-100': chip(tints.orange, calendar),
        '100-plus': chip(tints.green, calendar),
      }}
    />
  );
}

/** JG 21 (n47). */
export function ApproachOutcomeScreen() {
  return (
    <ChoiceScreen
      title="When you approach women, how does it usually go?"
      answerKey="approachOutcome"
      icons={{
        'brushed-off': chip(tints.red, ring('M9 9l6 6M15 9l-6 6')),
        'wraps-up': chip(
          tints.slate,
          <>
            <Path d="M9 14L4 9l5-5" />
            <Path d="M4 9h10.5a5.5 5.5 0 010 11H11" />
          </>,
        ),
        interview: chip(
          tints.purple,
          <>
            {bubble}
            <Path d="M10 8.8a2 2 0 113 1.7c-.6.4-1 .8-1 1.4M12 13.6h.01" />
          </>,
        ),
        friendly: chip(
          tints.yellow,
          <>
            {bubble}
            <Path d="M9 9.5a3 3 0 006 0" />
          </>,
        ),
        attraction: chip(
          tints.green,
          ring('M8.5 14a4 4 0 007 0M9 9.5h.01M15 9.5h.01'),
        ),
      }}
    />
  );
}

/** JG 22 (s16). */
export function ConversationLengthScreen() {
  return (
    <ChoiceScreen
      title="How long are your conversations on average?"
      answerKey="conversationLength"
      icons={{
        'under-1': chip(tints.red, clock),
        '1-5': chip(tints.orange, clock),
        '5-15': chip(tints.slate, clock),
        '15-30': chip(tints.sky, clock),
        '30-plus': chip(tints.green, clock),
      }}
    />
  );
}

/** JG 23 (n45). "Never" skips JG 24 and JG 26. */
export function AskOftenScreen() {
  return (
    <ChoiceScreen
      title="How often do you ask for her number?"
      answerKey="askNumber"
      icons={{
        always: chip(tints.green, frequency.yes),
        sometimes: chip(tints.orange, frequency.half),
        rarely: chip(tints.slate, frequency.low),
        never: chip(tints.red, frequency.no),
      }}
    />
  );
}

/** JG 24 (n43). "Never" skips JG 26. */
export function ContactScreen() {
  return (
    <ChoiceScreen
      title="How often do girls give you their contact info after you ask them?"
      answerKey="numberSuccess"
      icons={{
        usually: chip(tints.green, frequency.yes),
        sometimes: chip(tints.orange, frequency.half),
        rarely: chip(tints.slate, frequency.low),
        never: chip(tints.red, frequency.no),
      }}
    />
  );
}

/** JG 25 (n46). */
export function AskWhenScreen() {
  return (
    <ChoiceScreen
      title="At what point in the conversation do you ask for her number?"
      answerKey="askTiming"
      icons={{
        'after-opener': chip(tints.orange, bubble),
        'small-talk': chip(tints.slate, dots),
        longer: chip(tints.green, phone),
      }}
    />
  );
}

/** JG 26 (n44). */
export function AfterNumberScreen() {
  return (
    <ChoiceScreen
      title="How does it usually go after you get her number?"
      answerKey="afterNumber"
      icons={{
        'no-texting': chip(tints.sky, phone),
        'no-reply': chip(tints.slate, dots),
        fades: chip(
          tints.orange,
          <>
            <Path d="M3 4h12v8H8l-3 3v-3H3z" />
            <Path d="M9 15v2h7l3 3v-3h2V9h-3" />
          </>,
        ),
        'goes-nowhere': chip(
          tints.purple,
          <>
            <Path d="M4 6h16M4 11h16M4 16h11" />
            <Path d="M18 16l2 2-2 2" />
          </>,
        ),
        dates: chip(
          tints.date,
          <>
            <Rect x="3.5" y="5" width="17" height="15" rx="2.5" />
            <Path d="M3.5 10h17M8 3v4M16 3v4" />
            <Path d="M9 15l2 2 4-4" />
          </>,
        ),
      }}
    />
  );
}

/** JG 27 (s18). */
export function AttractionScreen() {
  return (
    <SliderScreen
      title="How do you rate your ability to create attraction in a conversation?"
      answerKey="attraction"
      compact
    />
  );
}

/** JG 28 (s19). */
export function GroupScreen() {
  return (
    <SliderScreen
      title="How comfortable are you talking to a group of girls?"
      answerKey="groupComfort"
      compact
    />
  );
}

/** JG 29 (s23). */
export function SkillsScreen() {
  return (
    <ChoiceScreen
      title="How would you rate your skills with women overall?"
      answerKey="skillLevel"
      icons={{
        starting: chip(tints.red, bars(tints.red, 1)),
        'getting-there': chip(tints.yellow, bars(tints.yellow, 2)),
        'pretty-good': chip(tints.green, bars(tints.green, 3)),
        advanced: chip(tints.purple, bars(tints.purple, 4)),
      }}
    />
  );
}

// s13 puts the slider's bubble 45pt under the subtitle. s14, s18 and s19 put
// their slider box at 315 whatever their titles' lengths, and a title that
// large text pushes lower keeps 24pt above the bubble.
const regularGap = 45;
const compactSliderTop = 315;
const compactMinimumGap = 24;

const styles = StyleSheet.create({
  choices: { marginTop: 24 },
});
