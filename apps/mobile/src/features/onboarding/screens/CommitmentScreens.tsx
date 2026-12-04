import { StyleSheet, View } from 'react-native';
import { Circle, Path, Rect } from 'react-native-svg';
import { isAnswered, type OptionValueOf } from '../answers';
import { ChoiceQuestion } from '../components/ChoiceList';
import { ContinueButton } from '../components/ContinueButton';
import { IconChip } from '../components/IconChip';
import { OnboardingScaffold } from '../components/OnboardingScaffold';
import { useOnboarding } from '../OnboardingProvider';
import { ProfileQuestion } from './ProfileQuestion';

// n36's icons and tints, on a 24×24 grid.
const commitmentIcons = {
  extremely: (
    <IconChip tint="#E06A5A">
      <Path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.3a2.5 2.5 0 0 0 2.5 2.8Z" />
    </IconChip>
  ),
  very: (
    <IconChip tint="#E8955A">
      <Path d="M13 2 3 14h9l-1 8 10-12h-9Z" />
    </IconChip>
  ),
  somewhat: (
    <IconChip tint="#E8B84A">
      <Circle cx={12} cy={12} r={9} />
      <Path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" />
    </IconChip>
  ),
  'a-little': (
    <IconChip tint="#5DBB89">
      <Path d="M7 20h10M10 20c5.5-2.5.8-6.4 3-10" />
      <Path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8Z" />
      <Path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2Z" />
    </IconChip>
  ),
  trying: (
    <IconChip tint="#8FB3D9">
      <Path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2Z" />
    </IconChip>
  ),
} as const satisfies Record<OptionValueOf<'commitment'>, unknown>;

/** JG 38: how committed the user is. */
export function CommitmentScreen() {
  const { answers, next } = useOnboarding();
  return (
    <OnboardingScaffold
      title="How committed are you to improving this part of your life?"
      footer={
        <ContinueButton
          disabled={!isAnswered(answers, 'commitment')}
          onPress={next}
        />
      }
    >
      <View style={styles.list}>
        <ChoiceQuestion
          answerKey="commitment"
          dense="tall"
          icons={commitmentIcons}
        />
      </View>
    </OnboardingScaffold>
  );
}

// n41's icons: a calendar, then the stopwatch it draws for each daily pace.
const practiceIcons = {
  'few-a-week': (
    <IconChip tint="#8FB3D9">
      <Rect x={3.5} y={5} width={17} height={15} rx={2.5} />
      <Path d="M3.5 10h17M8 3v4M16 3v4" />
    </IconChip>
  ),
  'one-a-day': (
    <IconChip tint="#5DBB89">
      <Circle cx={12} cy={13.5} r={7.5} />
      <Path d="M12 13.5V10M9.5 2.5h5M18 6.5l1.5-1.5" />
    </IconChip>
  ),
} as const satisfies Record<OptionValueOf<'practice'>, unknown>;

/** JG 39's first line, which repeats the JG 38 answer in plain words. */
const youSaid: Record<OptionValueOf<'commitment'>, string> = {
  extremely: 'You said you’re all in.',
  very: 'You said you’re very committed.',
  somewhat: 'You said you’re somewhat committed.',
  'a-little': 'You said you’re a little committed.',
  trying: 'You said you’re just trying it out.',
};

/** JG 39: how often the user can practice, at most one challenge a day. */
export function PracticeScreen() {
  const { commitment } = useOnboarding().answers;
  const said = commitment ? `${youSaid[commitment]} ` : '';
  return (
    <ProfileQuestion
      title="How often can you practice?"
      subtitle={`${said}You can change this any time.`}
      answerKey="practice"
      dense="tall"
      icons={practiceIcons}
    />
  );
}

const styles = StyleSheet.create({ list: { marginTop: 24 } });
