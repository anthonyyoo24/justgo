import { StyleSheet, TextInput } from 'react-native';
import { isAnswered, questions } from '../answers';
import { ContinueButton } from '../components/ContinueButton';
import { displayFont, onboardingColors } from '../components/onboarding-style';
import { OnboardingScaffold } from '../components/OnboardingScaffold';
import { useOnboarding } from '../OnboardingProvider';

/**
 * JG 5–6 (02, 02b): the name the app calls the user, in one large centred
 * field with the keyboard up. Continue waits for a name and sits above the
 * keyboard. The name stays on the phone with the other answers.
 */
export function NameScreen() {
  const { answers, answer, next } = useOnboarding();
  const name = answers.name ?? '';
  const ready = isAnswered(answers, 'name');
  const finish = () => {
    if (!ready) return;
    answer('name', name.trim());
    next();
  };
  return (
    <OnboardingScaffold
      title="What should we call you?"
      footerAboveKeyboard
      footer={<ContinueButton disabled={!ready} onPress={finish} />}
    >
      <TextInput
        accessibilityLabel="Your name"
        autoFocus
        autoCapitalize="words"
        autoComplete="given-name"
        autoCorrect={false}
        textContentType="givenName"
        returnKeyType="done"
        submitBehavior="blurAndSubmit"
        maxLength={questions.name.maxLength}
        placeholder="Enter your name"
        placeholderTextColor={onboardingColors.namePlaceholder}
        selectionColor={onboardingColors.peach}
        cursorColor={onboardingColors.peach}
        value={name}
        onChangeText={(text) => answer('name', text === '' ? undefined : text)}
        onSubmitEditing={finish}
        style={[styles.field, name === '' && styles.empty]}
      />
    </OnboardingScaffold>
  );
}

const styles = StyleSheet.create({
  // The board's field sits at 262, 92pt under a one-line title, 4pt wider
  // than the title on each side.
  field: {
    ...displayFont,
    marginTop: 92,
    marginHorizontal: -4,
    paddingTop: 0,
    paddingBottom: 12,
    borderBottomWidth: 1.5,
    borderBottomColor: onboardingColors.backBorder,
    fontSize: 30,
    lineHeight: 36,
    textAlign: 'center',
    color: onboardingColors.text,
  },
  // 02b sets its placeholder in the regular weight.
  empty: { fontWeight: '400' },
});
