import { useRouter } from 'expo-router';
import { useId } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { ScaledText } from '../../../components/typography/ScaledText';
import { stopPaint } from '../../../theme/stop-paint';
import {
  onboardingColors,
  useBoardInsets,
} from '../components/onboarding-style';
import { useOnboarding } from '../OnboardingProvider';

/** JG 4 draws its photo's ground, its fade and its text in these. */
const ground = '#0B2133';
const secondaryFill = '#173552';
const secondaryLip = '#0E243A';
const secondaryBorder = 'rgba(249, 239, 232, 0.10)';
const bodyText = 'rgba(249, 239, 232, 0.88)';

/** JG 4 is set in the system face, and its Begin label in the rounded one. */
const systemFont = Platform.select({
  web: "-apple-system, 'SF Pro Display', 'SF Pro Text', system-ui, 'Helvetica Neue', sans-serif",
  default: undefined,
});
const roundedFont = Platform.select({
  ios: 'ui-rounded',
  web: "ui-rounded, 'SF Pro Rounded', -apple-system, system-ui, sans-serif",
  default: undefined,
});

/** The board's photo is 800pt tall on an 844pt screen. */
const photoBottomGap = 44;
/** The fade starts 470pt down the 844pt board. */
const fadeHeight = 844 - 470;

/**
 * JG 4: Welcome, inside the onboarding flow. Begin moves on to the questions;
 * "I already have an account" opens provider sign-in, whose Back returns here.
 *
 * The board's photo is not in the repository yet, so a plain block of the same
 * size stands in for it. The board's language menu is left out: the app has
 * one language.
 */
export function WelcomeScreen() {
  const { next } = useOnboarding();
  const router = useRouter();
  const board = useBoardInsets();
  const fadeId = `welcome-fade-${useId()}`;
  return (
    <View style={styles.screen}>
      <View
        testID="welcome-photo-placeholder"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.photo}
      />
      <Svg
        width="100%"
        height={fadeHeight}
        style={styles.fade}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Defs>
          <LinearGradient id={fadeId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" {...stopPaint(ground, 0)} />
            <Stop offset="0.28" {...stopPaint(ground, 0.45)} />
            <Stop offset="0.52" {...stopPaint(ground, 0.82)} />
            <Stop offset="0.74" {...stopPaint(ground, 1)} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${fadeId})`} />
      </Svg>
      <View style={[styles.content, { bottom: board.bottom(47) }]}>
        <View style={styles.copy}>
          <ScaledText accessibilityRole="header" style={styles.title}>
            Welcome to JustGO
          </ScaledText>
          <ScaledText style={styles.body}>
            Build up your courage with one approach a day.{'\n'}Become more
            confident and create an abundant dating life.
          </ScaledText>
          <ScaledText style={styles.body}>
            Ready to achieve your potential?
          </ScaledText>
        </View>
        <View style={styles.buttons}>
          <Pressable
            accessibilityRole="button"
            onPress={next}
            style={({ pressed }) => [
              styles.button,
              styles.begin,
              pressed && styles.pressed,
            ]}
          >
            <ScaledText maxFontSizeMultiplier={1.6} style={styles.beginLabel}>
              Begin
            </ScaledText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/account/sign-in')}
            style={({ pressed }) => [
              styles.button,
              styles.account,
              pressed && styles.pressed,
            ]}
          >
            <ScaledText maxFontSizeMultiplier={1.6} style={styles.accountLabel}>
              I already have an account
            </ScaledText>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ground },
  photo: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: photoBottomGap,
    backgroundColor: onboardingColors.rowFill,
  },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  content: { position: 'absolute', left: 18, right: 18, gap: 29 },
  // The board sets the text 18.67pt from the left and 14pt from the right.
  copy: { marginLeft: 0.67, marginRight: -4, gap: 14 },
  title: {
    fontFamily: systemFont,
    fontWeight: '500',
    fontSize: 27,
    lineHeight: 32,
    letterSpacing: -1.07,
    color: onboardingColors.text,
  },
  body: {
    fontFamily: systemFont,
    fontWeight: '400',
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.4,
    color: bodyText,
  },
  buttons: { gap: 8 },
  button: {
    minHeight: 53,
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingBottom: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  begin: {
    backgroundColor: onboardingColors.peach,
    boxShadow: `inset 0 -4px 0 ${onboardingColors.peachLip}`,
  },
  account: {
    backgroundColor: secondaryFill,
    borderWidth: 1,
    borderColor: secondaryBorder,
    boxShadow: `inset 0 -4px 0 ${secondaryLip}`,
  },
  pressed: { transform: [{ translateY: 2 }] },
  beginLabel: {
    fontFamily: roundedFont,
    fontWeight: '700',
    fontSize: 16,
    lineHeight: 19,
    letterSpacing: -0.4,
    color: onboardingColors.onPeach,
  },
  accountLabel: {
    fontFamily: systemFont,
    fontWeight: '500',
    fontSize: 16,
    lineHeight: 19,
    letterSpacing: -0.4,
    color: onboardingColors.text,
  },
});
