import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { ScaledText as Text } from './typography/ScaledText';
import { useTheme } from '../platform/appearance/appearance';
import { layout, radii, spacing, typography } from '../theme/tokens';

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
        { backgroundColor: colors.primary },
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
  button: {
    minHeight: layout.buttonHeight,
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
    ...typography.label,
    textAlign: 'center',
    flexShrink: 1,
  },
});
