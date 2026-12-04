import { StyleSheet } from 'react-native';
import { ScaledText } from '../../../components/typography/ScaledText';
import { FadeUp } from '../components/FadeUp';
import {
  displayFont,
  onboardingColors,
  useBoardInsets,
} from '../components/onboarding-style';
import { TapToContinueScreen } from '../components/TapToContinueScreen';

/** JG 1: "Hey", the first screen. A tap anywhere continues. */
export function HeyScreen() {
  const board = useBoardInsets();
  return (
    <TapToContinueScreen accessibilityLabel="Hey. Tap to continue">
      <FadeUp delay={150} style={[styles.title, { top: board.top(150) }]}>
        <ScaledText accessibilityRole="header" style={styles.text}>
          Hey
        </ScaledText>
      </FadeUp>
    </TapToContinueScreen>
  );
}

const styles = StyleSheet.create({
  title: { position: 'absolute', left: 28, right: 28 },
  text: {
    ...displayFont,
    fontSize: 27,
    lineHeight: 27 * 1.36,
    color: onboardingColors.text,
  },
});
