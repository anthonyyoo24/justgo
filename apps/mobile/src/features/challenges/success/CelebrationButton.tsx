import { Pressable, StyleSheet, View } from 'react-native';
import { ScaledText as Text } from '../../../components/typography/ScaledText';
import { useTheme } from '../../../platform/appearance/appearance';
import { fontFamilies, radii } from '../../../theme/tokens';

/**
 * The motion board's Continue on Success and the streak screen: a 52-point
 * pill in the primary role on a 4-point lip. The app's `PrimaryButton` keeps
 * its 48-point minimum everywhere else.
 */
export function CelebrationButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.lip, { backgroundColor: colors.primaryLip }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: colors.primary },
          pressed && styles.pressed,
        ]}
      >
        <Text
          maxFontSizeMultiplier={2}
          style={[styles.label, { color: colors.onPrimary }]}
        >
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  lip: { borderRadius: radii.pill, paddingBottom: 4 },
  button: {
    minHeight: 52,
    borderRadius: radii.pill,
    paddingHorizontal: 24,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
  label: {
    fontFamily: fontFamilies.semibold,
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 20,
    textAlign: 'center',
  },
});
