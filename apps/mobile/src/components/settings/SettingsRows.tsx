import { Children, type PropsWithChildren, type ReactNode } from 'react';
import { Link, type Href } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useTheme } from '../../platform/appearance/appearance';
import {
  fontFamilies,
  layout,
  radii,
  spacing,
  typography,
} from '../../theme/tokens';
import { SettingsIcon, type SettingsIconName } from './SettingsIcon';
import { ScaledText as Text } from '../typography/ScaledText';

export function SettingsGroup({
  title,
  children,
}: PropsWithChildren<{ title: string }>) {
  const { colors } = useTheme();
  return (
    <View style={styles.group}>
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={2}
        style={[styles.heading, { color: colors.text }]}
      >
        {title}
      </Text>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.cardBorder },
        ]}
      >
        {Children.toArray(children).map((child, index) => (
          <View key={index}>
            {index > 0 && <SettingsRowDivider />}
            {child}
          </View>
        ))}
      </View>
    </View>
  );
}

export function SettingsRowDivider() {
  const { colors } = useTheme();
  return <View style={[styles.divider, { backgroundColor: colors.divider }]} />;
}

export function SettingsRowContent({
  icon,
  label,
  status,
  subtitle,
  chevron = false,
  accessory,
  destructive = false,
}: {
  icon: SettingsIconName;
  label: string;
  status?: string | undefined;
  subtitle?: string | undefined;
  chevron?: boolean;
  accessory?: ReactNode;
  destructive?: boolean;
}) {
  const { colors } = useTheme();
  const ink = { color: colors.cardText };
  const { fontScale } = useWindowDimensions();
  const expanded = fontScale > 1.3;
  const compactSubtitle = !!subtitle && !expanded;
  const firstLineHeight = typography.body.lineHeight * Math.min(fontScale, 2);
  return (
    <View style={[styles.row, expanded && styles.expandedRow]}>
      <View style={[styles.icon, expanded && { height: firstLineHeight }]}>
        <SettingsIcon
          name={icon}
          color={destructive ? colors.danger : colors.cardText}
        />
      </View>
      <View
        style={[
          styles.copy,
          compactSubtitle && [styles.compactCopy, { height: firstLineHeight }],
        ]}
      >
        <Text
          maxFontSizeMultiplier={2}
          style={[styles.label, ink, destructive && { color: colors.danger }]}
        >
          {label}
        </Text>
        {subtitle && (
          <Text
            maxFontSizeMultiplier={2}
            numberOfLines={compactSubtitle ? 1 : undefined}
            style={[
              styles.subtitle,
              ink,
              compactSubtitle && [
                styles.compactSubtitle,
                { top: firstLineHeight },
              ],
            ]}
          >
            {subtitle}
          </Text>
        )}
        {status && expanded && (
          <Text maxFontSizeMultiplier={2} style={[styles.expandedStatus, ink]}>
            {status}
          </Text>
        )}
      </View>
      {status && !expanded && (
        <Text maxFontSizeMultiplier={2} style={[styles.status, ink]}>
          {status}
        </Text>
      )}
      {Boolean(accessory) && (
        <View
          style={expanded && [styles.accessory, { minHeight: firstLineHeight }]}
        >
          {accessory}
        </View>
      )}
      {chevron && (
        <View style={[styles.chevron, expanded && { height: firstLineHeight }]}>
          <SettingsIcon name="chevron" />
        </View>
      )}
    </View>
  );
}

export function PendingSettingsRow({
  icon,
  label,
}: {
  icon: SettingsIconName;
  label: string;
}) {
  return (
    <View
      accessible
      accessibilityLabel={`${label}. Not available yet.`}
      accessibilityState={{ disabled: true }}
    >
      <SettingsRowContent icon={icon} label={label} status="Coming soon" />
    </View>
  );
}

export function SettingsActionRow({
  icon,
  label,
  onPress,
  disabled = false,
  busy = false,
  chevron = false,
  href,
  destructive = false,
}: {
  icon: SettingsIconName;
  label: string;
  disabled?: boolean;
  busy?: boolean;
  chevron?: boolean;
  destructive?: boolean;
} & ({ href: Href; onPress?: never } | { href?: never; onPress: () => void })) {
  const { colors } = useTheme();
  const control = (
    <Pressable
      accessibilityRole={href ? 'link' : 'button'}
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => pressed && { opacity: 0.65 }}
    >
      <SettingsRowContent
        icon={icon}
        label={label}
        destructive={destructive}
        chevron={chevron && !busy}
        accessory={
          busy ? (
            <ActivityIndicator
              color={colors.cardText}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={`${label} in progress`}
            />
          ) : undefined
        }
      />
    </Pressable>
  );
  // Link supplies a real web anchor and native navigation; a disabled row has
  // no destination so Enter cannot bypass its busy guard.
  return href && !disabled && !busy ? (
    <Link href={href} asChild>
      {control}
    </Link>
  ) : (
    control
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  heading: {
    ...typography.heading,
    fontFamily: fontFamilies.display,
    fontSize: 23,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.25,
  },
  card: {
    borderRadius: radii.card,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  divider: {
    marginLeft: spacing.lg + 24 + spacing.lg,
    marginRight: spacing.lg,
    height: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: layout.buttonHeight + spacing.sm,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  expandedRow: { alignItems: 'flex-start' },
  icon: { width: 24, height: 24, flexShrink: 0, justifyContent: 'center' },
  copy: { flex: 1, gap: spacing.xs },
  label: typography.body,
  subtitle: typography.caption,
  // Keep the ordinary row's original intrinsic height, icon and control bounds.
  // Larger text uses normal flow so its full description can wrap accessibly.
  compactCopy: { transform: [{ translateY: -6 }] },
  compactSubtitle: {
    position: 'absolute',
    left: 0,
    right: 0,
    fontSize: 10,
    lineHeight: 14,
  },
  status: {
    ...typography.caption,
    maxWidth: 76,
    textAlign: 'right',
    flexShrink: 1,
  },
  expandedStatus: typography.caption,
  accessory: {
    justifyContent: 'center',
    minHeight: layout.minTouchTarget,
    flexShrink: 0,
  },
  chevron: { width: 24, flexShrink: 0, justifyContent: 'center' },
});
