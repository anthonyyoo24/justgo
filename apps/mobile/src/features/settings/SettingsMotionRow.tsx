import { StyleSheet, View } from 'react-native';
import { ScaledText as Text } from '../../components/typography/ScaledText';
import { useMotionPreferences } from '../../platform/motion/motion';
import { fontFamilies, spacing } from '../../theme/tokens';
import { useTheme } from '../../platform/appearance/appearance';
import { SettingsToggleRow } from '../../components/settings/SettingsToggleRow';
import { useHapticFeedback } from '../../platform/haptics/haptics';

const description = 'Reduce animated movement in JustGO.';

export function SettingsMotionRow() {
  const { colors } = useTheme();
  const feedback = useHapticFeedback();
  const { reduceMotion, systemReduced, loading, saving, error, setReduced } =
    useMotionPreferences();
  const disabled = loading || saving || systemReduced !== false;
  const phoneNotice =
    systemReduced === true
      ? 'Enabled by your phone’s accessibility setting.'
      : systemReduced === null && !loading
        ? 'Your phone’s setting is unavailable. Motion stays reduced.'
        : null;
  return (
    <View>
      <SettingsToggleRow
        icon="motion"
        label="Reduce motion"
        hint={phoneNotice ?? description}
        subtitle={description}
        disabled={disabled}
        busy={loading || saving}
        value={reduceMotion}
        // Keep this status change animated in both directions. The phone's
        // accessibility preference still suppresses the control's movement.
        reduceMotion={loading || systemReduced !== false}
        onValueChange={(enabled) => {
          // Replace the native switch's implicit tap with preference-aware input
          // feedback. The motion provider owns storage failure feedback.
          feedback('selection');
          void setReduced(enabled);
        }}
      />
      {phoneNotice && (
        <Text style={[styles.notice, { color: colors.settings.subtitle }]}>
          {phoneNotice}
        </Text>
      )}
      {error && (
        <Text
          accessibilityRole="alert"
          style={[styles.notice, { color: colors.settings.label }]}
        >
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
});
