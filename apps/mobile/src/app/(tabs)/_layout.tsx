import { StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tabs } from 'expo-router/js-tabs';
import { useTheme } from '../../platform/appearance/appearance';
import { NavigationIcon } from '../../components/NavigationIcon';
import { ScaledText as Text } from '../../components/typography/ScaledText';
import { fontFamilies } from '../../theme/tokens';

// Boards A5 and A6: two labeled tabs centered 139 points apart, the icon 12
// below the bar's top edge and the label 6 below the icon.
const tabSpan = 139;
const itemPadding = 5;
const labelScaleLimit = 1.3;
const tabBarTopPadding = 12 - itemPadding;
function tabBarBottomPadding(insetBottom: number) {
  return Math.max(insetBottom - 2, 8);
}

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const labelLine = 16 * Math.min(fontScale, labelScaleLimit);
  const { colors } = useTheme();
  const paddingBottom = tabBarBottomPadding(insets.bottom);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'none',
        tabBarActiveTintColor: colors.tabActive,
        tabBarInactiveTintColor: colors.tabInactive,
        tabBarLabelPosition: 'below-icon',
        tabBarLabel: ({ focused, color, children }) => (
          <Text
            maxFontSizeMultiplier={labelScaleLimit}
            style={[
              styles.label,
              {
                color,
                fontFamily: focused ? fontFamilies.bold : fontFamilies.medium,
              },
            ]}
          >
            {children}
          </Text>
        ),
        tabBarIconStyle: styles.icon,
        tabBarItemStyle: styles.item,
        tabBarStyle: {
          backgroundColor: colors.tabBar,
          borderTopColor: colors.tabBarBorder,
          height:
            tabBarTopPadding +
            itemPadding +
            28 +
            4.5 +
            labelLine +
            paddingBottom,
          paddingTop: tabBarTopPadding,
          paddingBottom,
          paddingHorizontal: Math.max(
            insets.left,
            insets.right,
            (width - 2 * tabSpan) / 2,
          ),
        },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarAccessibilityLabel: 'Home',
          tabBarIcon: ({ color, focused }) => (
            <NavigationIcon
              name="home"
              color={color}
              active={focused}
              cutout={colors.tabCutout}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="progress"
        options={{
          title: 'Progress',
          tabBarAccessibilityLabel: 'Progress',
          tabBarIcon: ({ color, focused }) => (
            <NavigationIcon
              name="progress"
              color={color}
              active={focused}
              cutout={colors.tabCutout}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  icon: { width: 28, height: 28 },
  item: { paddingBottom: 0 },
  // Inter 13 on a 16 line box sits where the board's 13/13 label sits 6 below
  // the icon.
  label: {
    marginTop: 4.5,
    fontSize: 13,
    lineHeight: 16,
    letterSpacing: 0.1,
    textAlign: 'center',
  },
});
