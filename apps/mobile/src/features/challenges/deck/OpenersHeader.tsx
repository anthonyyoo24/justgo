import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Stop,
} from 'react-native-svg';
import { ScaledText } from '../../../components/typography/ScaledText';
import { useTheme } from '../../../platform/appearance/appearance';
import { stopPaint } from '../../../theme/stop-paint';
import { fontFamilies } from '../../../theme/tokens';
import { useSvgId } from '../success/scene';

const gear =
  'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z';
const flame =
  'M12 1.8c.9 3.2 6.2 5.6 6.2 11.6a6.2 6.2 0 01-12.4 0c0-2.6 1.3-4.4 2.8-5.6.2 1.9 1 3 2.2 3.5-.5-3.6.1-6.6 1.2-9.5z';
const flameCore =
  'M12 12.2c1.4 1.3 2.6 2.6 2.6 4.4a2.6 2.6 0 01-5.2 0c0-1.8 1.2-3.1 2.6-4.4z';
// The flame is artwork with its own two-stop fill per board, not a UI role.
const flameStops = {
  light: ['#E98C6A', '#C8603F'],
  dark: ['#F2A882', '#D9714F'],
} as const;
const control = 46;

/**
 * The Openers header (W1S1LF, W1S1LFC): the streak fire with its day count,
 * the page's hidden heading and the round Settings gear.
 */
export function OpenersHeader({
  streak,
  onStreak,
}: {
  streak: number;
  onStreak: () => void;
}) {
  const { appearance, colors } = useTheme();
  const foreground = colors.openers.foreground;
  const [top, bottom] = flameStops[appearance];
  // Expo web keeps other screens mounted, so a fixed id would paint their flame.
  const flameId = useSvgId('streak-flame');
  return (
    <View style={styles.header}>
      <Pressable
        testID="streak-button"
        accessibilityRole="button"
        accessibilityLabel={`${streak}-day streak`}
        onPress={onStreak}
        style={[
          styles.streak,
          {
            backgroundColor: colors.openers.streakFill,
            borderColor: colors.openers.streakBorder,
          },
        ]}
      >
        <Svg
          testID="streak-flame"
          width={31}
          height={31}
          viewBox="0 0 24 24"
          aria-hidden
        >
          <Defs>
            <LinearGradient id={flameId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" {...stopPaint(top)} />
              <Stop offset="1" {...stopPaint(bottom)} />
            </LinearGradient>
          </Defs>
          <Path d={flame} fill={`url(#${flameId})`} />
          <Path d={flameCore} fill={colors.iconChip} />
        </Svg>
        <ScaledText
          maxFontSizeMultiplier={1.3}
          style={[styles.count, { color: foreground }]}
        >
          {streak}
        </ScaledText>
      </Pressable>
      {/* The board hides its heading; screen readers still land on it. */}
      <Text accessibilityRole="header" style={styles.hidden}>
        Find an opener
      </Text>
      <Link href="/settings" asChild>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Open Settings"
          // Link's asChild Slot refuses a style array on web, so pass one object.
          style={{
            ...styles.settings,
            backgroundColor: colors.openers.control,
          }}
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
              stroke={foreground}
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Circle
              cx="12"
              cy="12"
              r="3"
              fill="none"
              stroke={foreground}
              strokeWidth={1.8}
            />
          </Svg>
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  // The boards set the 46pt row 8 below the status bar, 20 from each edge.
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: control,
    marginHorizontal: 20,
  },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: control,
    // The 1.5 outline sits inside the board's 9 and 15 padding, so the navy
    // pill, whose outline is clear, keeps the board's size.
    paddingLeft: 7.5,
    paddingRight: 13.5,
    gap: 2,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  count: { fontFamily: fontFamilies.extrabold, fontSize: 19, lineHeight: 23 },
  // A 1pt clip, as the board's visually hidden h1. Zero opacity would also
  // hide it from VoiceOver.
  hidden: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 1,
    height: 1,
    overflow: 'hidden',
  },
  settings: {
    width: control,
    height: control,
    borderRadius: control / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
