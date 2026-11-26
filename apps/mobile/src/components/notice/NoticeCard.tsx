import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { ScaledText as Text } from '../typography/ScaledText';
import { colors, fontFamilies } from '../../theme/tokens';

export type NoticeIcon = 'offline' | 'storage' | 'alert' | 'account' | 'saved';

// Board B3 ("Saving banner" row): a cream card with a peach icon circle, one
// line of ink text and an optional ink pill. Saving problems and short toasts
// share it, so every notice in the app looks the same.
const coral = '#D9714F';
const iconPaths: Record<NoticeIcon, ReactNode> = {
  offline: (
    <>
      <Path d="M12 20h.01" />
      <Path d="M8.5 16.43a5 5 0 0 1 7 0" />
      <Path d="M5 12.86a10 10 0 0 1 5.17-2.69" />
      <Path d="M19 12.86a10 10 0 0 0-2-1.43" />
      <Path d="M2 8.82a15 15 0 0 1 4.18-2.65" />
      <Path d="M22 8.82a15 15 0 0 0-11.29-3.76" />
      <Path d="m2 2 20 20" />
    </>
  ),
  storage: (
    <>
      <Path d="M22 12H2" />
      <Path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
      <Path d="M6 16h.01" />
      <Path d="M10 16h.01" />
    </>
  ),
  alert: (
    <>
      <Circle cx="12" cy="12" r="10" />
      <Path d="M12 8v4" />
      <Path d="M12 16h.01" />
    </>
  ),
  account: (
    <>
      <Path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <Circle cx="12" cy="7" r="4" />
    </>
  ),
  saved: <Path d="M20 6 9 17l-5-5" />,
};

export function NoticeCard({
  icon,
  message,
  action,
  onClose,
  style,
  testID,
}: {
  icon: NoticeIcon;
  message: string;
  /** A button drawn as the ink pill, such as `NoticePill` or a link button. */
  action?: ReactNode;
  /** Shows a × after the action that closes the notice. */
  onClose?: () => void;
  style?: ViewStyle;
  testID?: string;
}) {
  return (
    <View testID={testID} style={[styles.card, style]}>
      <View style={styles.icon}>
        <Svg
          width={19}
          height={19}
          viewBox="0 0 24 24"
          fill="none"
          stroke={coral}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden={true}
        >
          {iconPaths[icon]}
        </Svg>
      </View>
      <Text
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        maxFontSizeMultiplier={2}
        style={styles.message}
      >
        {message}
      </Text>
      {action}
      {onClose && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={6}
          onPress={onClose}
          style={({ pressed }) => [styles.close, pressed && styles.pressed]}
        >
          <Svg
            width={16}
            height={16}
            viewBox="0 0 24 24"
            fill="none"
            stroke={colors.ink}
            strokeWidth={2.4}
            strokeLinecap="round"
            aria-hidden={true}
          >
            <Path d="M18 6 6 18" />
            <Path d="m6 6 12 12" />
          </Svg>
        </Pressable>
      )}
    </View>
  );
}

/** The pill's look, for a button that owns its own press, like a link button. */
export const noticePill = StyleSheet.create({
  // Board B3 keeps the label on one line, so the pill never shrinks.
  button: {
    flexGrow: 0,
    flexShrink: 0,
    minWidth: 44,
    minHeight: 36,
    paddingVertical: 0,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: fontFamilies.bold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.cream,
  },
});

export function NoticePillLabel({ children }: { children: string }) {
  return (
    <Text
      numberOfLines={1}
      maxFontSizeMultiplier={1.6}
      style={noticePill.label}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 10,
    borderRadius: 22,
    backgroundColor: colors.cream,
    boxShadow: '0px 12px 34px rgba(5, 18, 30, 0.4)',
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: colors.peach,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // 32 points drawn, 44 to touch with the hit slop.
  close: {
    width: 32,
    height: 32,
    marginLeft: -4,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.55 },
  message: {
    flex: 1,
    fontFamily: fontFamilies.semibold,
    fontSize: 14,
    lineHeight: 19,
    color: colors.ink,
  },
});
