import { useContext } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  type ViewProps,
} from 'react-native';
import {
  SafeAreaInsetsContext,
  SafeAreaView,
} from 'react-native-safe-area-context';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import Svg, { Path } from 'react-native-svg';
import { NavigationIcon } from './NavigationIcon';
import { useNoticeSpace } from './notice/clearance';
import { ScaledText as Text } from './typography/ScaledText';
import { useTheme } from '../platform/appearance/appearance';
import { fontFamilies } from '../theme/tokens';

// W1S1LF and W1S1LFC: a 66 point pill 28 above the bottom edge, 16 from the
// left and 96 from the right, and a 66 point round "+" 16 from the right.
const barHeight = 66;
const barBottom = 28;
const edge = 16;
const actionGap = 14;
const labelScaleLimit = 1.3;

/** The height a tab screen keeps clear at its bottom so the bar covers nothing. */
export const floatingTabBarSpace = barBottom + barHeight;

/** The space under a tab screen's content: zero outside the tabs. */
export function useFloatingTabBarSpace() {
  return useContext(BottomTabBarHeightContext) ?? 0;
}

/**
 * A non-scrolling tab page that keeps `clearance` points above the tab bar.
 * The JS pill reports its space through context. iOS draws the native tab
 * bar, which reports none, but each native tab's safe area ends above that
 * bar, so the page adds its measured bottom inset instead. Scroll views need
 * none of this on iOS, because native tabs inset the first one for them.
 */
export function TabBarClearView({
  clearance,
  style,
  ...props
}: ViewProps & { clearance: number }) {
  const space = useFloatingTabBarSpace();
  if (Platform.OS === 'ios') {
    return (
      <SafeAreaView
        {...props}
        edges={['bottom']}
        style={[style, { paddingBottom: clearance }]}
      />
    );
  }
  return (
    <View {...props} style={[style, { paddingBottom: clearance + space }]} />
  );
}

/**
 * Keeps notices right above the tab bar while this tab is focused. The JS
 * pill reports its own space. iOS draws the native tab bar, which reports
 * none, but each native tab's safe area ends at that bar, so the tab reports
 * its bottom inset instead.
 */
export function useTabBarNoticeSpace(focused: boolean) {
  const bottom = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  useNoticeSpace(Platform.OS === 'ios' && focused ? bottom : 0);
}

export type FloatingTab = {
  key: string;
  label: string;
  icon: 'openers' | 'progress';
  selected: boolean;
  onPress: () => void;
  onLongPress?: () => void;
};

/**
 * The floating tab pill. The "+" renders only when `onLogApproach` is given;
 * the pill keeps its place either way.
 */
export function FloatingTabBar({
  tabs,
  onLogApproach,
}: {
  tabs: readonly FloatingTab[];
  onLogApproach?: (() => void) | undefined;
}) {
  const { colors } = useTheme();
  // Saving notices and toasts float just above the pill.
  useNoticeSpace(floatingTabBarSpace);
  const pill = colors.tabPill;
  return (
    <View testID="floating-tab-bar" pointerEvents="box-none" style={styles.bar}>
      <View
        testID="floating-tab-bar-pill"
        accessibilityRole="tablist"
        accessibilityLabel="Tabs"
        style={[styles.pill, { backgroundColor: pill.track }]}
      >
        {tabs.map((tab) => {
          const color = tab.selected ? pill.selected : pill.unselected;
          return (
            <Pressable
              key={tab.key}
              testID={`floating-tab-${tab.key}`}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              aria-selected={tab.selected}
              accessibilityState={{ selected: tab.selected }}
              onPress={tab.onPress}
              onLongPress={tab.onLongPress}
              style={[
                styles.item,
                tab.selected && { backgroundColor: pill.selectedFill },
              ]}
            >
              <NavigationIcon name={tab.icon} color={color} />
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={labelScaleLimit}
                style={[
                  styles.label,
                  {
                    color,
                    fontFamily: tab.selected
                      ? fontFamilies.bold
                      : fontFamilies.medium,
                  },
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {onLogApproach && (
        <Pressable
          testID="log-approach"
          accessibilityRole="button"
          accessibilityLabel="Log an approach"
          onPress={onLogApproach}
          style={[styles.action, { backgroundColor: pill.action }]}
        >
          <Svg width={28} height={28} viewBox="0 0 24 24" aria-hidden={true}>
            <Path
              d="M12 5v14M5 12h14"
              fill="none"
              stroke={pill.onAction}
              strokeWidth={2.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: floatingTabBarSpace,
  },
  pill: {
    position: 'absolute',
    left: edge,
    right: edge + barHeight + actionGap,
    bottom: barBottom,
    height: barHeight,
    borderRadius: 999,
    flexDirection: 'row',
  },
  item: {
    flex: 1,
    margin: 5,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  // Inter 12.5 on a 12.5 line, as the boards set it.
  label: { fontSize: 12.5, lineHeight: 12.5, textAlign: 'center' },
  action: {
    position: 'absolute',
    right: edge,
    bottom: barBottom,
    width: barHeight,
    height: barHeight,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
