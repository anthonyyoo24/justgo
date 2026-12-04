import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { ScaledText } from '../../../components/typography/ScaledText';
import { fontFamilies } from '../../../theme/tokens';
import { useOnboarding } from '../OnboardingProvider';
import { ContinueButton } from './ContinueButton';
import { FadeUp } from './FadeUp';
import { OnboardingScaffold } from './OnboardingScaffold';
import { displayFont, onboardingColors } from './onboarding-style';

export type FactPoint = {
  /** An `IconChip`. */
  readonly icon: ReactNode;
  /** The point's text. Wrap figures in `Emphasis`. */
  readonly text: ReactNode;
};

/**
 * A "Did you know…" step (JG 14, 19, 34): an image well, the serif heading,
 * a bold lead line, points with icon chips that fade up one after another,
 * and the source line above Continue.
 */
export function FactLayout({
  image,
  lead,
  points,
  source,
}: {
  /** Fills the 196pt well. Leave it out to keep the empty tinted well. */
  image?: ReactNode;
  lead: ReactNode;
  points: readonly FactPoint[];
  source: string;
}) {
  const { next } = useOnboarding();
  return (
    <OnboardingScaffold
      wide
      contentTop={150}
      footer={<ContinueButton onPress={next} />}
    >
      <View style={styles.well}>{image}</View>
      <View style={styles.body}>
        <ScaledText accessibilityRole="header" style={styles.heading}>
          Did you know…
        </ScaledText>
        <ScaledText style={styles.lead}>{lead}</ScaledText>
        <View style={styles.points}>
          {points.map((point, index) => (
            <FadeUp key={index} delay={200 + index * 250} style={styles.point}>
              <View style={styles.icon}>{point.icon}</View>
              <ScaledText style={styles.pointText}>{point.text}</ScaledText>
            </FadeUp>
          ))}
        </View>
        <ScaledText style={styles.source}>{source}</ScaledText>
      </View>
    </OnboardingScaffold>
  );
}

const styles = StyleSheet.create({
  well: {
    height: 196,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: 'rgba(252, 225, 203, 0.14)',
  },
  body: { marginTop: 22 },
  heading: {
    ...displayFont,
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.2,
    color: onboardingColors.text,
  },
  lead: {
    marginTop: 10,
    fontFamily: fontFamilies.bold,
    fontSize: 16.5,
    lineHeight: 23,
    color: onboardingColors.text,
  },
  points: { marginTop: 20, gap: 18 },
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: 13 },
  icon: { marginTop: 1 },
  pointText: {
    flex: 1,
    fontFamily: fontFamilies.medium,
    fontSize: 15,
    lineHeight: 21,
    color: 'rgba(249, 239, 232, 0.80)',
  },
  source: {
    marginTop: 28,
    marginHorizontal: 12,
    textAlign: 'center',
    fontFamily: fontFamilies.medium,
    fontSize: 10.5,
    lineHeight: 15,
    color: onboardingColors.muted,
    opacity: 0.8,
  },
});
