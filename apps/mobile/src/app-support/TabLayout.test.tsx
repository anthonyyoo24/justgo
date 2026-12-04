import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { Platform } from 'react-native';
import {
  BottomTabBarHeightCallbackContext,
  Tabs,
  type BottomTabBarProps,
} from 'expo-router/js-tabs';
import { NativeTabs } from 'expo-router/native-tabs';
import TabLayout from '../app/(tabs)/_layout';
import { AppearanceContext } from '../platform/appearance/appearance';
import { themes } from '../theme/palettes';

jest.mock('expo-router/js-tabs', () => {
  const actual = jest.requireActual<typeof import('expo-router/js-tabs')>(
    'expo-router/js-tabs',
  );
  const Tabs = Object.assign(
    jest.fn(({ children }: { children: ReactNode }) => children),
    { Screen: jest.fn(() => null) },
  );
  return {
    Tabs,
    BottomTabBarHeightCallbackContext: actual.BottomTabBarHeightCallbackContext,
    BottomTabBarHeightContext: actual.BottomTabBarHeightContext,
  };
});
jest.mock('expo-router/native-tabs', () => {
  const Trigger = Object.assign(
    jest.fn(() => null),
    { Icon: jest.fn(() => null), Label: jest.fn(() => null) },
  );
  return {
    NativeTabs: Object.assign(
      jest.fn(({ children }: { children: ReactNode }) => children),
      { Trigger },
    ),
  };
});
// The sheet reads the account's journal, which this test does not mount.
jest.mock('../features/approaches/LogApproachSheet', () => {
  const { Text } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    LogApproachSheet: ({ onClose }: { onClose: () => void }) => (
      <Text testID="log-sheet-stand-in" onPress={onClose}>
        Log sheet
      </Text>
    ),
  };
});
// The trial reminder reads the app runtime, which this test does not mount.
// TrialReminderPrompt.test.tsx covers it.
jest.mock('./notifications/TrialReminderPrompt', () => {
  const { Text } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    TrialReminderPrompt: () => (
      <Text testID="trial-reminder-stand-in">Trial reminder</Text>
    ),
  };
});
jest.mock('react-native-svg', () =>
  jest.requireActual('../../test-support/svg'),
);

type LayoutProps = {
  tabBar: (props: BottomTabBarProps) => ReactElement;
  screenOptions: {
    headerShown: boolean;
    sceneStyle: { backgroundColor: string };
  };
};

function layoutProps() {
  return (Tabs as unknown as jest.Mock).mock.lastCall?.[0] as LayoutProps;
}
function screens() {
  return (Tabs.Screen as unknown as jest.Mock).mock.calls
    .slice(-3)
    .map(
      ([props]) =>
        props as { name: string; options: { title?: string; href?: null } },
    );
}

type TriggerProps = {
  name: string;
  role?: string;
  disabled?: boolean;
  accessibilityLabel?: string;
  contentStyle?: { backgroundColor: string };
  listeners?: { tabPress: () => void };
  unstable_nativeProps?: unknown;
};
function triggers() {
  return (NativeTabs.Trigger as unknown as jest.Mock).mock.calls
    .slice(-3)
    .map(([props]) => props as TriggerProps);
}
function inTheme(appearance: 'dark' | 'light', ui: ReactElement) {
  return (
    <AppearanceContext.Provider
      value={{
        ...themes[appearance],
        loading: false,
        saving: false,
        error: null,
        setAppearance: async () => {},
      }}
    >
      {ui}
    </AppearanceContext.Provider>
  );
}

function navigator(index: number, defaultPrevented = false) {
  const emit = jest.fn(() => ({ defaultPrevented }));
  const navigateToTab = jest.fn();
  const props = {
    state: {
      index,
      routes: [
        { key: 'index-key', name: 'index' },
        { key: 'progress-key', name: 'progress' },
      ],
    },
    descriptors: {},
    emitter: { emit },
    navigateToTab,
    insets: { top: 0, right: 0, bottom: 34, left: 0 },
  } as unknown as BottomTabBarProps;
  return { props, emit, navigateToTab };
}

async function drawBar(
  appearance: 'dark' | 'light',
  index: number,
  defaultPrevented = false,
) {
  await render(inTheme(appearance, <TabLayout />));
  const nav = navigator(index, defaultPrevented);
  const onHeightChange = jest.fn();
  const screen = await render(
    inTheme(
      appearance,
      <BottomTabBarHeightCallbackContext.Provider value={onHeightChange}>
        {layoutProps().tabBar(nav.props)}
      </BottomTabBarHeightCallbackContext.Provider>,
    ),
  );
  return { screen, onHeightChange, ...nav };
}

describe('on iOS', () => {
  it.each(['dark', 'light'] as const)(
    'draws the native bar with Openers, Progress and a separate "+" in %s',
    async (appearance) => {
      await render(inTheme(appearance, <TabLayout />));
      const { colors } = themes[appearance];
      // Labels, icons and the "+" stay white in both themes, in Inter.
      const content = '#FFFFFF';
      expect(
        (NativeTabs as unknown as jest.Mock).mock.lastCall?.[0],
      ).toMatchObject({
        tintColor: content,
        iconColor: { default: content, selected: content },
        labelStyle: {
          default: { color: content, fontFamily: 'Inter_500Medium' },
          selected: { color: content, fontFamily: 'Inter_700Bold' },
        },
      });
      const [openers, progress, log] = triggers();
      expect([openers?.name, progress?.name, log?.name]).toEqual([
        'index',
        'progress',
        'log',
      ]);
      // The bar keeps its dark glass style, so iOS keeps unselected items light.
      for (const trigger of [openers, progress, log]) {
        expect(trigger?.unstable_nativeProps).toEqual({
          ios: { experimental_userInterfaceStyle: 'dark' },
        });
      }
      expect(openers?.contentStyle).toEqual({
        backgroundColor: colors.background,
      });
      expect(progress?.contentStyle).toEqual({
        backgroundColor: colors.background,
      });
      // The search role floats the "+" as its own glass circle on iOS 26.1+.
      expect(log).toMatchObject({
        role: 'search',
        disabled: true,
        accessibilityLabel: 'Log an approach',
      });
      expect(Tabs).not.toHaveBeenCalled();
    },
  );

  it('opens the log sheet from the "+" and drops it when the sheet closes', async () => {
    await render(inTheme('dark', <TabLayout />));
    expect(screen.queryByTestId('log-sheet-stand-in')).toBeNull();
    await act(() => triggers()[2]?.listeners?.tabPress());
    expect(screen.getByTestId('log-sheet-stand-in')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('log-sheet-stand-in'));
    expect(screen.queryByTestId('log-sheet-stand-in')).toBeNull();
  });

  it('holds the trial reminder while the log sheet is open', async () => {
    await render(inTheme('dark', <TabLayout />));
    expect(screen.getByTestId('trial-reminder-stand-in')).toBeTruthy();
    await act(() => triggers()[2]?.listeners?.tabPress());
    expect(screen.queryByTestId('trial-reminder-stand-in')).toBeNull();
    await fireEvent.press(screen.getByTestId('log-sheet-stand-in'));
    expect(screen.getByTestId('trial-reminder-stand-in')).toBeTruthy();
  });
});

describe('on web and Android', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'web');
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each(['dark', 'light'] as const)(
    'names the tabs Openers and Progress and paints the %s scenes',
    async (appearance) => {
      await render(inTheme(appearance, <TabLayout />));
      expect(layoutProps().screenOptions).toMatchObject({
        headerShown: false,
        sceneStyle: { backgroundColor: themes[appearance].colors.background },
      });
      expect(
        screens().map(({ name, options }) => [name, options.title]),
      ).toEqual([
        ['index', 'Openers'],
        ['progress', 'Progress'],
        ['log', undefined],
      ]);
      expect(screens()[2]?.options.href).toBeNull();
    },
  );

  it('replaces the stock bar with the floating pill, which reports the space it covers', async () => {
    const { screen, onHeightChange } = await drawBar('dark', 0);
    expect(screen.getByTestId('floating-tab-bar-pill')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Openers' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Progress' })).not.toBeSelected();
    expect(
      screen.getByRole('button', { name: 'Log an approach' }),
    ).toBeTruthy();
    expect(onHeightChange).toHaveBeenLastCalledWith(94);
  });

  it('opens the log sheet from the "+" and drops it when the sheet closes', async () => {
    // The bar renders beside the layout, from the props the layout gave Tabs.
    const Bar = () => layoutProps().tabBar(navigator(0).props);
    await render(
      inTheme(
        'dark',
        <>
          <TabLayout />
          <Bar />
        </>,
      ),
    );
    expect(screen.queryByTestId('log-sheet-stand-in')).toBeNull();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Log an approach' }),
    );
    expect(screen.getByTestId('log-sheet-stand-in')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('log-sheet-stand-in'));
    expect(screen.queryByTestId('log-sheet-stand-in')).toBeNull();
  });

  it('emits tabPress and moves to an unselected tab', async () => {
    const { screen, emit, navigateToTab } = await drawBar('light', 1);
    expect(screen.getByRole('tab', { name: 'Progress' })).toBeSelected();
    await fireEvent.press(screen.getByRole('tab', { name: 'Openers' }));
    expect(emit).toHaveBeenCalledWith({
      type: 'tabPress',
      target: 'index-key',
      canPreventDefault: true,
    });
    expect(navigateToTab).toHaveBeenCalledWith('index-key');

    navigateToTab.mockClear();
    await fireEvent.press(screen.getByRole('tab', { name: 'Progress' }));
    expect(navigateToTab).not.toHaveBeenCalled();
    await act(() =>
      fireEvent(screen.getByRole('tab', { name: 'Progress' }), 'longPress'),
    );
    expect(emit).toHaveBeenLastCalledWith({
      type: 'tabLongPress',
      target: 'progress-key',
    });
  });

  it('stays put when a listener prevents the tab press', async () => {
    const { screen, navigateToTab } = await drawBar('dark', 0, true);
    await fireEvent.press(screen.getByRole('tab', { name: 'Progress' }));
    expect(navigateToTab).not.toHaveBeenCalled();
  });
});
