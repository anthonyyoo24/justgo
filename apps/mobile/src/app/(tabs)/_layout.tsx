import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tabs } from 'expo-router/js-tabs';
import { useTheme } from '../../platform/appearance/appearance';
import { NavigationIcon } from '../../components/NavigationIcon';
export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'none',
        tabBarActiveTintColor: colors.tabActive,
        tabBarInactiveTintColor: colors.tabInactive,
        tabBarShowLabel: false,
        tabBarIconStyle: { marginTop: 5 + Math.min(insets.bottom, 5) },
        tabBarStyle: {
          backgroundColor: colors.tabBar,
          borderTopColor: colors.tabBarBorder,
          height: 52 + Math.min(insets.bottom, 12),
          paddingTop: 0,
          paddingBottom: Math.min(insets.bottom, 8),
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
            <NavigationIcon name="home" color={color} active={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="progress"
        options={{
          title: 'Progress',
          tabBarAccessibilityLabel: 'Progress',
          tabBarIcon: ({ color, focused }) => (
            <NavigationIcon name="progress" color={color} active={focused} />
          ),
        }}
      />
    </Tabs>
  );
}
