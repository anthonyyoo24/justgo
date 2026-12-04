import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { ScaledText } from '../../../components/typography/ScaledText';
import { useOnboarding } from '../OnboardingProvider';
import { FadeUp } from './FadeUp';
import { OnboardingScaffold } from './OnboardingScaffold';
import {
  balancedLines,
  displayFont,
  onboardingColors,
} from './onboarding-style';

export const loaderDuration = 2400;

/**
 * A loader step (JG 15, 16, 30, 31): centred serif text and no button. It
 * moves on by itself after `duration` ms, and Back from the next step skips
 * it (the step is `auto` in the flow).
 *
 * The boards centre the text in a box inset 40pt at the sides and 96pt at the
 * top and bottom. The scaffold's 36pt margin and 48pt bottom padding make up
 * the rest.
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
    <OnboardingScaffold contentTop={loaderInset.top} fill>
      <View style={styles.centre}>
        <FadeUp>
          <ScaledText
            accessibilityRole="header"
            lineBreakStrategyIOS="push-out"
            style={[styles.text, balancedLines]}
          >
            {text}
          </ScaledText>
        </FadeUp>
      </View>
    </OnboardingScaffold>
  );
}

/** The board's text box: `left/right: 40px`, `top/bottom: 96px`. */
export const loaderInset = { side: 40, top: 96, bottom: 96 };

const styles = StyleSheet.create({
  centre: {
    flexGrow: 1,
    justifyContent: 'center',
    marginHorizontal: loaderInset.side - 36,
    marginBottom: loaderInset.bottom - 48,
  },
  text: {
    ...displayFont,
    fontSize: 23,
    lineHeight: 31,
    letterSpacing: -0.2,
    textAlign: 'center',
    color: onboardingColors.text,
  },
});
