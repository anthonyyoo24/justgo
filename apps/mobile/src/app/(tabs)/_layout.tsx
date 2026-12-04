import { useContext, useLayoutEffect, useState } from 'react';
import { Platform } from 'react-native';
import {
  BottomTabBarHeightCallbackContext,
  Tabs,
  type BottomTabBarProps,
} from 'expo-router/js-tabs';
import { NativeTabs } from 'expo-router/native-tabs';
import {
  FloatingTabBar,
  floatingTabBarSpace,
} from '../../components/FloatingTabBar';
import { LogApproachSheet } from '../../features/approaches/LogApproachSheet';
import { TrialReminderPrompt } from '../../app-support/notifications/TrialReminderPrompt';
import { useTheme } from '../../platform/appearance/appearance';
import { colors as baseColors, fontFamilies } from '../../theme/tokens';

const tabs = {
  index: { label: 'Openers', icon: 'openers' },
  progress: { label: 'Progress', icon: 'progress' },
} as const;
const logApproachLabel = 'Log an approach';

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
      tabs={state.routes.flatMap((route, index) => {
        const selected = index === state.index;
        // The "log" route exists only for the native "+"; the pill draws its own.
        if (!(route.name in tabs)) return [];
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
  // The trial reminder waits while the log sheet is open, so two sheets never
  // stack.
  const sheet = logging ? (
    <LogApproachSheet onClose={() => setLogging(false)} />
  ) : (
    <TrialReminderPrompt />
  );
  // iOS draws the system Liquid Glass bar. Its "+" is a search-role tab, which
  // iOS 26.1+ floats as its own circle; it stays disabled, so pressing it only
  // opens the sheet. Web ignores `disabled`, so web and Android keep the pill.
  if (Platform.OS === 'ios') {
    const contentStyle = { backgroundColor: colors.background };
    // Every label, icon and the "+" stay white in both themes and both states,
    // in Inter; iOS still draws the glass and the selection.
    const content = baseColors.white;
    // iOS 26 glass recolors unselected items to contrast with what is behind
    // the bar. Its dark style keeps them light, so white reads everywhere.
    const nativeProps = {
      ios: { experimental_userInterfaceStyle: 'dark' },
    } as const;
    return (
      <>
        <NativeTabs
          tintColor={content}
          iconColor={{ default: content, selected: content }}
          labelStyle={{
            default: { color: content, fontFamily: fontFamilies.medium },
            selected: { color: content, fontFamily: fontFamilies.bold },
          }}
        >
          <NativeTabs.Trigger
            name="index"
            contentStyle={contentStyle}
            unstable_nativeProps={nativeProps}
          >
            <NativeTabs.Trigger.Icon
              src={require('../../../assets/tab-icons/openers.png')}
              renderingMode="template"
            />
            <NativeTabs.Trigger.Label>
              {tabs.index.label}
            </NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
          <NativeTabs.Trigger
            name="progress"
            contentStyle={contentStyle}
            unstable_nativeProps={nativeProps}
          >
            <NativeTabs.Trigger.Icon
              src={require('../../../assets/tab-icons/progress.png')}
              renderingMode="template"
            />
            <NativeTabs.Trigger.Label>
              {tabs.progress.label}
            </NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
          <NativeTabs.Trigger
            name="log"
            role="search"
            disabled
            unstable_nativeProps={nativeProps}
            accessibilityLabel={logApproachLabel}
            testID="log-approach-tab"
            listeners={{ tabPress: () => setLogging(true) }}
          >
            <NativeTabs.Trigger.Icon sf="plus" />
          </NativeTabs.Trigger>
        </NativeTabs>
        {sheet}
      </>
    );
  }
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
        <Tabs.Screen name="log" options={{ href: null }} />
      </Tabs>
      {sheet}
    </>
  );
}
