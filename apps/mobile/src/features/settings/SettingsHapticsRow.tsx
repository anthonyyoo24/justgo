import { Platform, StyleSheet, View } from 'react-native';
import { ScaledText as Text } from '../../components/typography/ScaledText';
import { SettingsToggleRow } from '../../components/settings/SettingsToggleRow';
import { useHapticPreferences } from '../../platform/haptics/haptics';
import { useReduceMotion } from '../../platform/motion/motion';
import { fontFamilies, spacing } from '../../theme/tokens';
import { useTheme } from '../../platform/appearance/appearance';

const description = 'Touch feedback for challenges and feeling selections.';

export function SettingsHapticsRow() {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const { enabled, available, loading, saving, error, setEnabled } =
    useHapticPreferences();
  const disabled = loading || saving;
  return (
    <View>
      <SettingsToggleRow
        icon="haptics"
        label="Haptics"
        hint={description}
        subtitle={description}
        disabled={disabled}
        busy={disabled}
        value={enabled}
        reduceMotion={reduceMotion}
        onValueChange={(next) => {
          void setEnabled(next);
        }}
      />
      {!available && (
        <Text style={[styles.notice, { color: colors.settings.subtitle }]}>
          {Platform.OS === 'web'
            ? 'Touch feedback is available in the iPhone app.'
            : __DEV__
              ? 'Touch feedback needs an updated iPhone development build.'
              : 'Touch feedback isn’t available on this device.'}
        </Text>
      )}
      {error && (
        <Text accessibilityRole="alert" style={[styles.notice, styles.error]}>
          {error}
        </Text>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  notice: {
    fontFamily: fontFamilies.medium,
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '500',
    paddingHorizontal: 14,
    paddingBottom: spacing.md,
  },
  error: { color: '#8B1E32' },
});
