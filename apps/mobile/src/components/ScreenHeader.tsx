import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../platform/appearance/appearance';
import { fontFamilies } from '../theme/tokens';

/**
 * The top header title every board draws: 21pt, tracked -0.3pt, on a 390pt
 * screen, where `scale` is 1.2.
 */
export function screenTitleType(scale: number) {
  return {
    fontFamily: fontFamilies.display,
    fontWeight: '700',
    fontSize: 17.5 * scale,
    lineHeight: 22 * scale,
    letterSpacing: -0.25 * scale,
  } as const;
}

export function ScreenHeader({
  title,
  scale,
  showSettings = true,
}: {
  title: string;
  scale: number;
  showSettings?: boolean;
}) {
  const ink = useTheme().colors.text;
  return (
    <View style={styles.header}>
      <View style={styles.slot} />
      <Text
        accessibilityRole="header"
        style={[styles.title, screenTitleType(scale), { color: ink }]}
      >
        {title}
      </Text>
      {showSettings ? (
        <Link href="/settings" asChild>
          <Pressable
            style={styles.profile}
            accessibilityRole="link"
            accessibilityLabel="Open Settings"
          >
            <Svg
              width={22 * scale}
              height={22 * scale}
              viewBox="0 0 24 24"
              aria-hidden
            >
              <Circle
                cx="12"
                cy="12"
                r="10"
                fill="none"
                stroke={ink}
                strokeWidth={0.9}
              />
              <Circle
                cx="12"
                cy="9"
                r="3.5"
                fill="none"
                stroke={ink}
                strokeWidth={0.9}
              />
              <Path
                d="M5.4 19.4C5.7 11.2 18.3 11.2 18.6 19.4"
                fill="none"
                stroke={ink}
                strokeWidth={0.9}
              />
            </Svg>
          </Pressable>
        </Link>
      ) : (
        <View style={styles.slot} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // The boards center a 23pt title row 8 below the status bar, 19.5 down. The
  // 44 row keeps its tap target, lifts 6.5 to put the title there and gives
  // the space back below, so the content under it stays where it was.
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    marginTop: -6.5,
    marginBottom: 6.5,
  },
  slot: { width: 44, minHeight: 44, flexShrink: 0 },
  profile: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, textAlign: 'center' },
});
