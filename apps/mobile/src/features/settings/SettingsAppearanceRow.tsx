import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { ScaledText as Text } from '../../components/typography/ScaledText';
import { SettingsRowContent } from '../../components/settings/SettingsRows';
import { useAppearancePreferences } from '../../platform/appearance/appearance';
import { useHapticFeedback } from '../../platform/haptics/haptics';
import type { Appearance } from '../../theme/palettes';
import { fontFamilies, spacing, typography } from '../../theme/tokens';

const choices: readonly { value: Appearance; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export function SettingsAppearanceRow() {
  const feedback = useHapticFeedback();
  const { appearance, colors, loading, saving, error, setAppearance } =
    useAppearancePreferences();
  const disabled = loading || saving;
  return (
    <View>
      <SettingsRowContent
        icon="appearance"
        label="Appearance"
        accessory={
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Appearance"
            style={[styles.track, { backgroundColor: colors.segmentTrack }]}
          >
            {choices.map(({ value, label }) => {
              const selected = appearance === value;
              const tint = selected
                ? colors.segmentSelectedText
                : colors.segmentInactive;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="radio"
                  accessibilityLabel={label}
                  accessibilityState={{ checked: selected, disabled }}
                  aria-checked={selected}
                  disabled={disabled}
                  onPress={() => {
                    if (selected) return;
                    feedback('selection');
                    // The provider reports a failed save in `error` below.
                    void setAppearance(value);
                  }}
                  style={[
                    styles.choice,
                    selected && { backgroundColor: colors.toggleOn },
                    disabled && !selected && styles.disabled,
                  ]}
                >
                  <ChoiceIcon appearance={value} color={tint} />
                  <Text
                    maxFontSizeMultiplier={1.6}
                    style={[styles.label, { color: tint }]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        }
      />
      {error && (
        <Text
          accessibilityRole="alert"
          style={[styles.notice, { color: colors.cardText }]}
        >
          {error}
        </Text>
      )}
    </View>
  );
}

function ChoiceIcon({
  appearance,
  color,
}: {
  appearance: Appearance;
  color: string;
}) {
  return (
    <Svg width={13} height={13} viewBox="0 0 24 24" aria-hidden>
      {appearance === 'light' && (
        <Circle
          cx={12}
          cy={12}
          r={4}
          stroke={color}
          strokeWidth={2.2}
          fill="none"
        />
      )}
      <Path
        d={
          appearance === 'light'
            ? 'M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41'
            : 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z'
        }
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    gap: 2,
    padding: 4,
    borderRadius: 999,
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  label: {
    fontFamily: fontFamilies.bold,
    fontSize: 12.5,
    lineHeight: 16,
  },
  disabled: { opacity: 0.5 },
  notice: {
    ...typography.caption,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
});
