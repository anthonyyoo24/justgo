import { useContext, useLayoutEffect, useState } from 'react';
import {
  BottomTabBarHeightCallbackContext,
  Tabs,
  type BottomTabBarProps,
} from 'expo-router/js-tabs';
import {
  FloatingTabBar,
  floatingTabBarSpace,
} from '../../components/FloatingTabBar';
import { LogApproachSheet } from '../../features/approaches/LogApproachSheet';
import { useTheme } from '../../platform/appearance/appearance';

const tabs = {
  index: { label: 'Openers', icon: 'openers' },
  progress: { label: 'Progress', icon: 'progress' },
} as const;

/**
 * The floating pill floats over the screens, so it reports the space it
 * covers. Its "+" opens the log sheet.
 */
function TabBar({
  state,
  emitter,
  navigateToTab,
  onLogApproach,
}: BottomTabBarProps & { onLogApproach?: () => void }) {
  const onHeightChange = useContext(BottomTabBarHeightCallbackContext);
  useLayoutEffect(() => {
    onHeightChange?.(floatingTabBarSpace);
  }, [onHeightChange]);
  return (
    <FloatingTabBar
      onLogApproach={onLogApproach}
      tabs={state.routes.map((route, index) => {
        const selected = index === state.index;
        const tab = tabs[route.name as keyof typeof tabs];
        return {
          key: route.name,
          label: tab.label,
          icon: tab.icon,
          selected,
          onPress: () => {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!selected && !event.defaultPrevented) navigateToTab(route.key);
          },
          onLongPress: () =>
            emitter.emit({ type: 'tabLongPress', target: route.key }),
        };
      })}
    />
  );
}

export default function TabLayout() {
  const { colors } = useTheme();
  // The sheet mounts only while it is open, so each opening starts fresh.
  const [logging, setLogging] = useState(false);
  return (
    <>
      <Tabs
        tabBar={(props) => (
          <TabBar {...props} onLogApproach={() => setLogging(true)} />
        )}
        screenOptions={{
          headerShown: false,
          animation: 'none',
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        <Tabs.Screen name="index" options={{ title: tabs.index.label }} />
        <Tabs.Screen name="progress" options={{ title: tabs.progress.label }} />
      </Tabs>
      {logging && <LogApproachSheet onClose={() => setLogging(false)} />}
    </>
  );
}
