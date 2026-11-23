import { Link, type LinkProps } from 'expo-router';
import { StyleSheet } from 'react-native';
import { useTheme } from '../platform/appearance/appearance';
import { spacing, typography } from '../theme/tokens';

export function NavigationLink({ style, ...props }: LinkProps) {
  const { colors } = useTheme();
  return (
    <Link {...props} style={[styles.link, { color: colors.text }, style]} />
  );
}

export function SettingsLink() {
  return (
    <NavigationLink href="/settings" accessibilityLabel="Open Settings">
      Settings
    </NavigationLink>
  );
}

const styles = StyleSheet.create({
  link: {
    ...typography.label,
    paddingVertical: spacing.md,
    minHeight: 44,
    textDecorationLine: 'underline',
  },
});
