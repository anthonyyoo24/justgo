import {
  Children,
  createContext,
  useContext,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import { Link, type Href } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useTheme } from '../../platform/appearance/appearance';
import { fontFamilies, spacing } from '../../theme/tokens';
import { SettingsIcon, type SettingsIconName } from './SettingsIcon';
import { ScaledText as Text } from '../typography/ScaledText';

// Rows pad 8pt above and below, or 10pt when they carry a subtitle or a
// control (S1). Account and Data space theirs at 11pt (U1, V1), and a delete
// card at 10pt, so a group can set its rows' padding.
const RowPadding = createContext<number | undefined>(undefined);
// Settings and Account draw a warm chevron (S1, U1). The Data rows draw a cooler
// one (V1).
type ChevronRole = 'chevron' | 'dataChevron';
const RowChevron = createContext<ChevronRole>('chevron');

export function SettingsGroup({
  title,
  footnote,
  rowPadding,
  chevron = 'chevron',
  children,
}: PropsWithChildren<{
  /** The small label above the card. A delete card has none (U1, V1). */
  title?: string | undefined;
  /** A short note under the card, such as how to log out (U1). */
  footnote?: string | undefined;
  rowPadding?: number | undefined;
  /** The theme role that colors the rows' trailing chevrons. */
  chevron?: ChevronRole;
}>) {
  const { colors } = useTheme();
  const roles = colors.settings;
  return (
    <View style={[styles.group, !title && styles.untitledGroup]}>
      {title && (
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={2}
          style={[styles.heading, { color: roles.sectionLabel }]}
        >
          {title}
        </Text>
      )}
      <View
        testID="settings-group-card"
        style={[
          styles.card,
          {
            backgroundColor: roles.card,
            borderColor: roles.cardBorder,
            boxShadow: roles.cardShadow,
          },
        ]}
      >
        <RowPadding.Provider value={rowPadding}>
          <RowChevron.Provider value={chevron}>
            {Children.toArray(children).map((child, index) => (
              <View key={index}>
                {index > 0 && <SettingsRowDivider />}
                {child}
              </View>
            ))}
          </RowChevron.Provider>
        </RowPadding.Provider>
      </View>
      {footnote && (
        <Text
          maxFontSizeMultiplier={2}
          style={[styles.footnote, { color: roles.footnote }]}
        >
          {footnote}
        </Text>
      )}
    </View>
  );
}

export function SettingsRowDivider() {
  const { colors } = useTheme();
  return (
    <View
      testID="settings-row-divider"
      style={[styles.divider, { backgroundColor: colors.settings.divider }]}
    />
  );
}

export type SettingsRowTrailing = 'chevron' | 'external';

export function SettingsRowContent({
  icon,
  label,
  status,
  subtitle,
  chevron = false,
  trailing = chevron ? 'chevron' : undefined,
  accessory,
  destructive = false,
}: {
  icon: SettingsIconName;
  label: string;
  status?: string | undefined;
  subtitle?: string | undefined;
  /** Shorthand for `trailing="chevron"`. */
  chevron?: boolean;
  /** The mark at the row's end: a chevron, or an arrow for a link that leaves JustGO. */
  trailing?: SettingsRowTrailing | undefined;
  accessory?: ReactNode;
  destructive?: boolean;
}) {
  const { colors } = useTheme();
  const roles = colors.settings;
  const groupPadding = useContext(RowPadding);
  const chevronRole = useContext(RowChevron);
  const { fontScale } = useWindowDimensions();
  const expanded = fontScale > 1.3;
  const hasAccessory = Boolean(accessory);
  // Board S1 pads a row with a subtitle 10pt and every other row 8pt, so a
  // 34pt chip, a 36pt segmented control or 32pt links set its height.
  const paddingVertical = groupPadding ?? (subtitle ? 10 : 8);
  const ink = { color: destructive ? colors.danger : roles.label };
  const quiet = { color: roles.subtitle };
  return (
    <View
      style={[styles.row, { paddingVertical }, expanded && styles.expandedRow]}
    >
      <View
        testID="settings-row-chip"
        style={[
          styles.chip,
          { backgroundColor: destructive ? roles.dangerChip : roles.chip },
        ]}
      >
        <SettingsIcon
          name={icon}
          color={destructive ? colors.danger : roles.label}
        />
      </View>
      <View style={styles.copy}>
        <Text maxFontSizeMultiplier={2} style={[styles.label, ink]}>
          {label}
        </Text>
        {subtitle && (
          <Text maxFontSizeMultiplier={2} style={[styles.subtitle, quiet]}>
            {subtitle}
          </Text>
        )}
        {status && expanded && (
          <Text maxFontSizeMultiplier={2} style={[styles.subtitle, quiet]}>
            {status}
          </Text>
        )}
      </View>
      {status && !expanded && (
        <Text maxFontSizeMultiplier={2} style={[styles.status, quiet]}>
          {status}
        </Text>
      )}
      {hasAccessory && <View style={styles.accessory}>{accessory}</View>}
      {trailing && (
        <View style={styles.trailing}>
          <SettingsIcon
            name={trailing}
            color={destructive ? roles.dangerChevron : roles[chevronRole]}
          />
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
  trailing = chevron ? 'chevron' : undefined,
  href,
  destructive = false,
}: {
  icon: SettingsIconName;
  label: string;
  disabled?: boolean;
  busy?: boolean;
  chevron?: boolean;
  trailing?: SettingsRowTrailing | undefined;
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
        trailing={busy ? undefined : trailing}
        accessory={
          busy ? (
            <ActivityIndicator
              color={colors.settings.label}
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
  group: {},
  untitledGroup: { marginTop: 10 },
  heading: {
    fontFamily: fontFamilies.bold,
    fontSize: 10.5,
    lineHeight: 11,
    fontWeight: '700',
    letterSpacing: 1.7,
    textTransform: 'uppercase',
    marginLeft: 6,
    marginBottom: 7,
  },
  card: {
    borderRadius: 22,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  footnote: {
    fontFamily: fontFamilies.medium,
    fontSize: 12.5,
    lineHeight: 17.5,
    fontWeight: '500',
    marginTop: spacing.sm,
    marginHorizontal: 6,
  },
  divider: { height: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: spacing.md,
  },
  expandedRow: { alignItems: 'flex-start' },
  chip: {
    width: 34,
    height: 34,
    borderRadius: 17,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  label: {
    fontFamily: fontFamilies.semibold,
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '600',
  },
  subtitle: {
    fontFamily: fontFamilies.medium,
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '500',
  },
  status: {
    fontFamily: fontFamilies.medium,
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '500',
    maxWidth: 76,
    textAlign: 'right',
    flexShrink: 1,
  },
  accessory: {
    justifyContent: 'center',
    minHeight: 34,
    flexShrink: 0,
  },
  trailing: {
    width: 16,
    height: 34,
    flexShrink: 0,
    justifyContent: 'center',
  },
});
