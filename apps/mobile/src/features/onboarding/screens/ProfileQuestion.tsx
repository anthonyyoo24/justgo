import { StyleSheet, View } from 'react-native';
import { isAnswered, type ChoiceKey } from '../answers';
import {
  ChoiceQuestion,
  type ChoiceDensity,
  type ChoiceIcons,
} from '../components/ChoiceList';
import { ContinueButton } from '../components/ContinueButton';
import { OnboardingScaffold } from '../components/OnboardingScaffold';
import { useOnboarding } from '../OnboardingProvider';

/**
 * One profile question (JG 7–13): the title and subtitle, the choice rows 24pt
 * below (16pt for the dense n39 and n40 lists), and Continue once answered.
 */
export function ProfileQuestion({
  title,
  subtitle,
  answerKey,
  icons,
  dense = false,
}: {
  title: string;
  subtitle: string;
  answerKey: ChoiceKey;
  icons?: ChoiceIcons;
  dense?: ChoiceDensity;
}) {
  const { answers, next } = useOnboarding();
  // Only the shorter rows come with the 21pt title and the 16pt list gap.
  const compact = dense === true || dense === 'snug' || dense === 'tight';
  return (
    <OnboardingScaffold
      title={title}
      subtitle={subtitle}
      // n39 and n40 set their longer questions at 21pt.
      titleStyle={compact ? styles.denseTitle : undefined}
      footer={
        <ContinueButton
          disabled={!isAnswered(answers, answerKey)}
          onPress={next}
        />
      }
    >
      <View style={compact ? styles.denseList : styles.list}>
        <ChoiceQuestion answerKey={answerKey} dense={dense} icons={icons} />
      </View>
    </OnboardingScaffold>
  );
}

const styles = StyleSheet.create({
  denseTitle: { fontSize: 21, lineHeight: 27.3, letterSpacing: -0.3 },
  list: { marginTop: 24 },
  denseList: { marginTop: 16 },
});
