import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Ground } from '../../../components/Ground';
import { ScaledText } from '../../../components/typography/ScaledText';
import { fontFamilies } from '../../../theme/tokens';
import { useOnboarding } from '../OnboardingProvider';
import { FadeUp } from './FadeUp';
import { onboardingColors, useBoardInsets } from './onboarding-style';

/**
 * A bare intro screen (JG 1–3): the whole screen is one Continue button, with
 * the "tap to continue" hint and peach arrow at the bottom right. Children are
 * the screen's text, laid out by the screen. The hint fades up after
 * `hintDelay` ms, as drawn.
 */
export function TapToContinueScreen({
  children,
  accessibilityLabel,
  hintDelay = 1600,
}: {
  children: ReactNode;
  /** What a screen reader says for the screen, ending in the action. */
  accessibilityLabel: string;
  hintDelay?: number;
}) {
  const { next } = useOnboarding();
  const board = useBoardInsets();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Continues to the next screen"
      onPress={next}
      style={styles.screen}
    >
      <Ground />
      {children}
      <FadeUp
        delay={hintDelay}
        duration={700}
        style={[styles.hint, { bottom: board.bottom(48) }]}
      >
        <View style={styles.hintRow}>
          <ScaledText maxFontSizeMultiplier={1.6} style={styles.hintText}>
            tap to continue
          </ScaledText>
          <Svg
            width={17}
            height={17}
            viewBox="0 0 24 24"
            fill="none"
            stroke={onboardingColors.peach}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <Path d="M5 12h14M13 5l7 7-7 7" />
          </Svg>
        </View>
      </FadeUp>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: onboardingColors.background },
  hint: { position: 'absolute', right: 28 },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hintText: {
    fontFamily: fontFamilies.medium,
    fontSize: 15,
    lineHeight: 18,
    color: onboardingColors.muted,
  },
});
