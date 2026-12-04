import { StyleSheet, View } from 'react-native';
import { Path, Rect } from 'react-native-svg';
import { isAnswered } from '../answers';
import { ChoiceQuestion } from '../components/ChoiceList';
import { ContinueButton } from '../components/ContinueButton';
import { IconChip } from '../components/IconChip';
import { OnboardingScaffold } from '../components/OnboardingScaffold';
import { useOnboarding } from '../OnboardingProvider';

// The board's venue icons and tints, on a 24×24 grid.
const icons = {
  cafe: (
    <IconChip tint="#E8955A">
      <Path d="M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Zm12 1h2a3 3 0 0 1 0 6h-2M2 22h18M7 2v4m4-4v4m4-4v4" />
    </IconChip>
  ),
  gym: (
    <IconChip tint="#E06A5A">
      <Path d="M3 5h4v14H3zM17 5h4v14h-4zM7 10h10v4H7M1 9v6m22-6v6" />
    </IconChip>
  ),
  campus: (
    <IconChip tint="#6FA0E0">
      <Path d="M22 10 12 5 2 10l10 5 10-5ZM6 12v5c3 2 9 2 12 0v-5M22 10v6" />
    </IconChip>
  ),
  streets: (
    <IconChip tint="#8C9AAD">
      <Path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0ZM20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0ZM16 17h4M4 13h4" />
    </IconChip>
  ),
  park: (
    <IconChip tint="#5DBB89">
      <Path d="M12 22V7m0 8c-8 1-11-6-7-8 0-6 7-8 9-3 6-2 9 6 4 8 0 3-3 4-6 3ZM5 22h14" />
    </IconChip>
  ),
  bookstore: (
    <IconChip tint="#9C8AD9">
      <Path d="M3 5c3-1 6-1 9 1v14c-3-2-6-2-9-1V5Zm18 0c-3-1-6-1-9 1v14c3-2 6-2 9-1V5Z" />
    </IconChip>
  ),
  bars: (
    <IconChip tint="#E8607A">
      <Path d="M8 22h8M12 13v9M6 3h12l-1 5a5 5 0 0 1-10 0Z" />
    </IconChip>
  ),
  transit: (
    <IconChip tint="#E8B84A">
      <Rect x={5} y={3} width={14} height={14} rx={3} />
      <Path d="M5 10h14M9 13.5h.01M15 13.5h.01M8.5 21l1.5-4M15.5 21 14 17" />
    </IconChip>
  ),
} as const;

/**
 * JG 36: which venues suit the user's daily challenges. The picks stay on the
 * phone with the other onboarding answers.
 */
export function VenuesScreen() {
  const { answers, next } = useOnboarding();
  return (
    <OnboardingScaffold
      title="Which venues make the most sense for your daily challenges?"
      subtitle="Pick all that apply."
      footer={
        <ContinueButton
          disabled={!isAnswered(answers, 'venues')}
          onPress={next}
        />
      }
    >
      <View style={styles.list}>
        <ChoiceQuestion answerKey="venues" dense="snug" icons={icons} />
      </View>
    </OnboardingScaffold>
  );
}

const styles = StyleSheet.create({ list: { marginTop: 24 } });
