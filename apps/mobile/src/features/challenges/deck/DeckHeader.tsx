import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Stop,
} from 'react-native-svg';
import { useTheme } from '../../../platform/appearance/appearance';
import { screenTitleType } from '../../../components/ScreenHeader';
import { fontFamilies } from '../../../theme/tokens';
import { useSvgId } from '../success/scene';
import { stopPaint } from '../../../theme/stop-paint';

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

const side = 62;

/** The deck header from boards A5 and A6: streak chip, title and Settings gear. */
export function DeckHeader({
  title,
  streak,
  scale,
}: {
  title: string;
  streak: number;
  scale: number;
}) {
  const { appearance, colors } = useTheme();
  const [top, bottom] = flameStops[appearance];
  // Expo web keeps other screens mounted, so a fixed id would paint their flame.
  const flameId = useSvgId('streak-flame');
  return (
    <View style={styles.header}>
      <View style={styles.side}>
        <View
          testID="streak-chip"
          accessible
          accessibilityLabel={`Current streak, ${streak} ${streak === 1 ? 'day' : 'days'}`}
          style={[styles.chip, { backgroundColor: colors.chip }]}
        >
          <Svg
            testID="streak-flame"
            width={22}
            height={22}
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
          <Text style={[styles.count, { color: colors.primary }]}>
            {streak}
          </Text>
        </View>
      </View>
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        style={[styles.title, screenTitleType(scale), { color: colors.text }]}
      >
        {title}
      </Text>
      <View style={[styles.side, styles.end]}>
        <Link href="/settings" asChild>
          <Pressable
            style={styles.gear}
            accessibilityRole="link"
            accessibilityLabel="Open Settings"
          >
            <Svg
              testID="settings-gear"
              width={24}
              height={24}
              viewBox="0 0 24 24"
              aria-hidden
            >
              <Path
                d={gear}
                fill="none"
                stroke={colors.text}
                strokeWidth={1.9}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Circle
                cx="12"
                cy="12"
                r="3"
                fill="none"
                stroke={colors.text}
                strokeWidth={1.9}
              />
            </Svg>
          </Pressable>
        </Link>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  // Boards A5 and A6 center the 34pt chip row 8 below the status bar, 25 down.
  // The 44 row lifts 1 to match and gives it back below.
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    marginTop: -1,
    marginBottom: 1,
  },
  side: { width: side, flexShrink: 0, justifyContent: 'center' },
  end: { alignItems: 'flex-end' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    minWidth: side,
    minHeight: 34,
    paddingLeft: 9,
    paddingRight: 13,
    gap: 6,
    borderRadius: 999,
  },
  count: { fontFamily: fontFamilies.extrabold, fontSize: 16, lineHeight: 20 },
  title: { flex: 1, textAlign: 'center' },
  // Boards A5 and A6 set the gear flush with the right margin; the 44px
  // target reaches in toward the title.
  gear: {
    width: 44,
    height: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});
