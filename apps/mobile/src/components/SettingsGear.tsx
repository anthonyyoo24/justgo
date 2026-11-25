import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../platform/appearance/appearance';

const gear =
  'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z';
const size = 46;
// The Openers boards' round control fill (W1S1LF navy, W1S1LFC cream).
const fill = {
  light: 'rgba(16, 44, 73, 0.07)',
  dark: 'rgba(249, 239, 232, 0.10)',
} as const;

/**
 * The round Settings gear the Openers boards draw top-right: a 46pt circle,
 * 8 below the status bar and 20 from the right edge. Both tab pages show it
 * in that same place, so switching tabs never moves it.
 */
export function SettingsGear() {
  const { appearance, colors } = useTheme();
  return (
    <Link href="/settings" asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Open Settings"
        // Link's asChild Slot refuses a style array on web, so pass one object.
        style={{ ...styles.button, backgroundColor: fill[appearance] }}
      >
        <Svg
          testID="settings-gear"
          width={22}
          height={22}
          viewBox="0 0 24 24"
          aria-hidden
        >
          <Path
            d={gear}
            fill="none"
            stroke={colors.text}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle
            cx="12"
            cy="12"
            r="3"
            fill="none"
            stroke={colors.text}
            strokeWidth={1.8}
          />
        </Svg>
      </Pressable>
    </Link>
  );
}

/**
 * The gear pinned to the top-right corner of a page that has no header row,
 * such as Progress. It sits above the page so the page's content never takes
 * its taps.
 */
export function SettingsGearCorner({ testID }: { testID?: string }) {
  return (
    <View testID={testID} style={styles.corner}>
      <SettingsGear />
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    width: size,
    height: size,
    borderRadius: size / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  corner: { position: 'absolute', top: 8, right: 20, zIndex: 1 },
});
