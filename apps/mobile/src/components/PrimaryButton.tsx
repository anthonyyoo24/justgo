import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { ScaledText as Text } from './typography/ScaledText';
import { useTheme } from '../platform/appearance/appearance';
import { fontFamilies, radii, spacing } from '../theme/tokens';

export function PrimaryButton({
  label,
  onPress,
  busy = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: colors.primary,
          // Every board draws the primary pill on a 4 point lip.
          boxShadow: `0px 4px 0px ${colors.primaryLip}`,
        },
        pressed && styles.pressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator
          color={colors.onPrimary}
          size="small"
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`${label} in progress`}
        />
      ) : (
        <Text
          maxFontSizeMultiplier={2}
          style={[styles.label, { color: colors.onPrimary }]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}
const styles = StyleSheet.create({
  // Boards R1 and R3: a 54 point pill with an Inter semibold 16 label.
  button: {
    minHeight: 54,
    borderRadius: radii.pill,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
  label: {
    fontFamily: fontFamilies.semibold,
    fontSize: 16,
    lineHeight: 20,
    textAlign: 'center',
    flexShrink: 1,
  },
});
