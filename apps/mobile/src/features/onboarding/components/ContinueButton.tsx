import { Pressable, StyleSheet } from 'react-native';
import { ScaledText } from '../../../components/typography/ScaledText';
import { fontFamilies } from '../../../theme/tokens';
import { onboardingColors } from './onboarding-style';

/**
 * The boards' 52pt peach button with its 4pt lip. Shared `PrimaryButton` is a
 * 54pt pill, so onboarding draws its own.
 */
export function ContinueButton({
  label = 'Continue',
  disabled = false,
  onPress,
}: {
  label?: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <ScaledText
        maxFontSizeMultiplier={1.6}
        style={[styles.label, disabled && styles.disabledLabel]}
      >
        {label}
      </ScaledText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: onboardingColors.peach,
    boxShadow: `0 4px 0 ${onboardingColors.peachLip}`,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  // 02b, 14b and r30c draw a waiting button muted, not a faded peach.
  disabled: {
    backgroundColor: onboardingColors.disabledFill,
    boxShadow: `0 4px 0 ${onboardingColors.rowLip}`,
  },
  pressed: { transform: [{ translateY: 2 }] },
  label: {
    fontFamily: fontFamilies.semibold,
    fontSize: 17,
    lineHeight: 20,
    color: onboardingColors.onPeach,
  },
  disabledLabel: { color: onboardingColors.disabledText },
});
