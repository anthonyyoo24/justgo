import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { ScaledText } from '../../../components/typography/ScaledText';
import { useOnboarding } from '../OnboardingProvider';
import { FadeUp } from './FadeUp';
import { OnboardingScaffold } from './OnboardingScaffold';
import { displayFont, onboardingColors } from './onboarding-style';

export const loaderDuration = 2400;

/**
 * A loader step (JG 15, 16, 30, 31): centred serif text and no button. It
 * moves on by itself after `duration` ms, and Back from the next step skips
 * it (the step is `auto` in the flow).
 */
export function LoaderScreen({
  text,
  duration = loaderDuration,
}: {
  /** Nest a peach `Text` for a phrase the board picks out. */
  text: ReactNode;
  duration?: number;
}) {
  // `next` changes only when the step does, so answers never restart the wait.
  const { next } = useOnboarding();
  useEffect(() => {
    const timer = setTimeout(next, duration);
    return () => clearTimeout(timer);
  }, [next, duration]);
  return (
    <OnboardingScaffold>
      <View style={styles.centre}>
        <FadeUp>
          <ScaledText accessibilityRole="header" style={styles.text}>
            {text}
          </ScaledText>
        </FadeUp>
      </View>
    </OnboardingScaffold>
  );
}

const styles = StyleSheet.create({
  centre: { minHeight: 480, justifyContent: 'center' },
  text: {
    ...displayFont,
    fontSize: 23,
    lineHeight: 31,
    textAlign: 'center',
    color: onboardingColors.text,
  },
});
