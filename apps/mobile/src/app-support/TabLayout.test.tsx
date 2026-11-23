import { render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import TabLayout from '../app/(tabs)/_layout';
import { AppearanceContext } from '../platform/appearance/appearance';
import { themes } from '../theme/palettes';

jest.mock('expo-router/js-tabs', () => {
  const Tabs = Object.assign(
    jest.fn(({ children }: { children: ReactNode }) => children),
    { Screen: jest.fn(() => null) },
  );
  return { Tabs };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: jest.fn(),
}));
jest.mock('react-native-svg', () =>
  jest.requireActual('../../test-support/svg'),
);

type ScreenOptions = {
  tabBarActiveTintColor: string;
  tabBarInactiveTintColor: string;
  tabBarLabelPosition: string;
  tabBarLabel: (props: {
    focused: boolean;
    color: string;
    children: string;
  }) => ReactElement;
  tabBarStyle: {
    backgroundColor: string;
    height: number;
    paddingTop: number;
    paddingBottom: number;
    paddingHorizontal: number;
  };
  tabBarIconStyle: object;
  sceneStyle: { backgroundColor: string };
};
type TabIcon = (props: { color: string; focused: boolean }) => ReactElement;

function lastOptions() {
  return (Tabs as unknown as jest.Mock).mock.lastCall?.[0]
    .screenOptions as ScreenOptions;
}
function screenOptions(name: string) {
  return (Tabs.Screen as unknown as jest.Mock).mock.calls
    .map(
      ([props]) =>
        props as {
          name: string;
          options: {
            tabBarIcon: TabIcon;
            tabBarAccessibilityLabel: string;
            title: string;
          };
        },
    )
    .filter((props) => props.name === name)
    .at(-1)!.options;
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

// The label grows with the user's text size up to 1.3 times, and the bar grows
// with it.
const labelScale = Math.min(Dimensions.get('window').fontScale, 1.3);

// Boards A5 and A6 draw a 92 point bar on a phone with a 34 point home
// indicator: the icon 12 below the top edge and the label under it.
it.each([
  { bottom: 0, height: 52.5, paddingBottom: 8 },
  { bottom: 34, height: 76.5, paddingBottom: 32 },
])(
  'places the icon 12 below the bar top and the label under it with bottom inset $bottom',
  async ({ bottom, height, paddingBottom }) => {
    jest.mocked(useSafeAreaInsets).mockReturnValue({
      bottom,
      top: 0,
      left: 0,
      right: 0,
    });
    await render(<TabLayout />);
    const options = lastOptions();
    expect(options.tabBarStyle).toMatchObject({
      height: height + 16 * labelScale,
      paddingTop: 7,
      paddingBottom,
    });
    expect(options.tabBarIconStyle).toEqual({ width: 28, height: 28 });
    expect(options.tabBarLabelPosition).toBe('below-icon');
    expect(options.sceneStyle.backgroundColor).toBe(
      themes.dark.colors.background,
    );
  },
);

it('centers the two tabs 139 points apart on any width', async () => {
  jest.mocked(useSafeAreaInsets).mockReturnValue({
    bottom: 0,
    top: 0,
    left: 0,
    right: 0,
  });
  await render(<TabLayout />);
  // The test window is 750 wide.
  expect(lastOptions().tabBarStyle.paddingHorizontal).toBe((750 - 278) / 2);
});

it.each([
  {
    appearance: 'dark' as const,
    bar: '#0B2133',
    active: '#F9EFE8',
    inactive: 'rgba(249, 239, 232, 0.5)',
  },
  {
    appearance: 'light' as const,
    bar: '#142F46',
    active: '#F9EFE8',
    inactive: 'rgba(249, 239, 232, 0.5)',
  },
])(
  'labels the $appearance tabs with board colors, bold when selected, and keeps their names',
  async ({ appearance, bar, active, inactive }) => {
    jest.mocked(useSafeAreaInsets).mockReturnValue({
      bottom: 0,
      top: 0,
      left: 0,
      right: 0,
    });
    await render(inTheme(appearance, <TabLayout />));
    const options = lastOptions();
    expect(options.tabBarStyle.backgroundColor).toBe(bar);
    expect(options.tabBarActiveTintColor).toBe(active);
    expect(options.tabBarInactiveTintColor).toBe(inactive);

    const label = (focused: boolean) =>
      render(
        options.tabBarLabel({
          focused,
          color: focused ? active : inactive,
          children: 'Progress',
        }),
      );
    const selected = await label(true);
    expect(
      StyleSheet.flatten(selected.getByText('Progress').props.style),
    ).toMatchObject({
      color: active,
      fontFamily: 'Inter_700Bold',
      fontSize: 13 * labelScale,
      letterSpacing: 0.1,
    });
    const unselected = await label(false);
    expect(
      StyleSheet.flatten(unselected.getByText('Progress').props.style),
    ).toMatchObject({ color: inactive, fontFamily: 'Inter_500Medium' });

    const home = screenOptions('index');
    expect(home.title).toBe('Home');
    expect(home.tabBarAccessibilityLabel).toBe('Home');
    expect(screenOptions('progress').tabBarAccessibilityLabel).toBe('Progress');
    // The selected Challenges card cuts its check out in the bar color.
    const icon = await render(
      home.tabBarIcon({ color: active, focused: true }),
    );
    expect(
      icon.container.queryAll((node) => node.type === 'Path').at(-1)!.props
        .stroke,
    ).toBe(bar);
  },
);
