import { act, fireEvent, render } from '@testing-library/react-native';
import { Dimensions, Platform, StyleSheet, Text } from 'react-native';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  FloatingTabBar,
  TabBarClearView,
  floatingTabBarSpace,
  useFloatingTabBarSpace,
  useTabBarNoticeSpace,
  type FloatingTab,
} from './FloatingTabBar';
import { useNoticeBottom } from './notice/clearance';
import { AppearanceContext } from '../platform/appearance/appearance';
import { themes, type Appearance } from '../theme/palettes';
import { fontFamilies } from '../theme/tokens';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../test-support/svg'),
);

const originalWindow = Dimensions.get('window');
beforeEach(async () => {
  await act(() =>
    Dimensions.set({ window: { ...originalWindow, fontScale: 1 } }),
  );
});
afterEach(async () => {
  jest.restoreAllMocks();
  await act(() => Dimensions.set({ window: originalWindow }));
});

const style = (node: { props: { style?: unknown } }) =>
  StyleSheet.flatten(node.props.style as never) ?? {};

function tabs(selected: 'openers' | 'progress' = 'openers'): FloatingTab[] {
  return [
    {
      key: 'index',
      label: 'Openers',
      icon: 'openers',
      selected: selected === 'openers',
      onPress: jest.fn(),
    },
    {
      key: 'progress',
      label: 'Progress',
      icon: 'progress',
      selected: selected === 'progress',
      onPress: jest.fn(),
    },
  ];
}

function draw(
  appearance: Appearance,
  props: Partial<Parameters<typeof FloatingTabBar>[0]> = {},
) {
  return render(
    <AppearanceContext.Provider
      value={{
        ...themes[appearance],
        loading: false,
        saving: false,
        error: null,
        setAppearance: async () => {},
      }}
    >
      <FloatingTabBar tabs={tabs()} {...props} />
    </AppearanceContext.Provider>,
  );
}

// W1S1LF (navy) and W1S1LFC (cream).
it.each([
  {
    appearance: 'dark',
    track: 'rgba(249, 239, 232, 0.09)',
    selectedFill: 'rgba(249, 239, 232, 0.17)',
    selected: '#F9EFE8',
    unselected: 'rgba(249, 239, 232, 0.58)',
    action: '#FCE1CB',
    onAction: '#102C49',
  },
  {
    appearance: 'light',
    track: 'rgba(16, 44, 73, 0.08)',
    selectedFill: 'rgba(16, 44, 73, 0.13)',
    selected: '#102C49',
    unselected: '#4F6176',
    action: '#142F46',
    onAction: '#F9EFE8',
  },
] as const)(
  'draws the $appearance pill and "+" in the board colors and places',
  async ({
    appearance,
    track,
    selectedFill,
    selected,
    unselected,
    action,
    onAction,
  }) => {
    const screen = await draw(appearance, { onLogApproach: () => {} });
    expect(style(screen.getByTestId('floating-tab-bar'))).toMatchObject({
      position: 'absolute',
      bottom: 0,
      height: 94,
    });
    expect(style(screen.getByTestId('floating-tab-bar-pill'))).toMatchObject({
      position: 'absolute',
      left: 16,
      right: 96,
      bottom: 28,
      height: 66,
      borderRadius: 999,
      backgroundColor: track,
    });
    expect(screen.getByLabelText('Tabs')).toHaveProp(
      'accessibilityRole',
      'tablist',
    );

    const openers = screen.getByRole('tab', { name: 'Openers' });
    const progress = screen.getByRole('tab', { name: 'Progress' });
    expect(openers).toBeSelected();
    expect(progress).not.toBeSelected();
    expect(style(openers)).toMatchObject({
      margin: 5,
      borderRadius: 999,
      gap: 4,
      backgroundColor: selectedFill,
    });
    expect(style(progress).backgroundColor).toBeUndefined();
    expect(style(screen.getByText('Openers'))).toMatchObject({
      color: selected,
      fontFamily: fontFamilies.bold,
      fontSize: 12.5,
      lineHeight: 12.5,
    });
    expect(style(screen.getByText('Progress'))).toMatchObject({
      color: unselected,
      fontFamily: fontFamilies.medium,
    });
    const shapes = (type: string) =>
      screen.container.queryAll((node) => node.type === type);
    const [bubble, plusIcon] = shapes('Path');
    expect(bubble!.props.stroke).toBe(selected);
    expect(new Set(shapes('Rect').map((node) => node.props.stroke))).toEqual(
      new Set([unselected]),
    );

    const plus = screen.getByRole('button', { name: 'Log an approach' });
    expect(style(plus)).toMatchObject({
      position: 'absolute',
      right: 16,
      bottom: 28,
      width: 66,
      height: 66,
      borderRadius: 999,
      backgroundColor: action,
    });
    const icon = plusIcon!;
    expect(icon.props).toMatchObject({
      d: 'M12 5v14M5 12h14',
      stroke: onAction,
      strokeWidth: 2.6,
    });
  },
);

it('hides the "+" until a log handler is given, and keeps the pill in place', async () => {
  const screen = await draw('dark');
  expect(screen.queryByRole('button', { name: 'Log an approach' })).toBeNull();
  expect(style(screen.getByTestId('floating-tab-bar-pill')).right).toBe(96);
});

it('calls each tab and the "+" on press', async () => {
  const items = tabs('progress');
  const onLogApproach = jest.fn();
  const screen = await draw('light', { tabs: items, onLogApproach });
  expect(screen.getByRole('tab', { name: 'Progress' })).toBeSelected();
  await fireEvent.press(screen.getByRole('tab', { name: 'Openers' }));
  expect(items[0]!.onPress).toHaveBeenCalledTimes(1);
  await fireEvent.press(
    screen.getByRole('button', { name: 'Log an approach' }),
  );
  expect(onLogApproach).toHaveBeenCalledTimes(1);
});

it('caps the label at 1.3 times the text size', async () => {
  await act(() =>
    Dimensions.set({ window: { ...originalWindow, fontScale: 2 } }),
  );
  const screen = await draw('dark');
  expect(style(screen.getByText('Openers')).fontSize).toBeCloseTo(12.5 * 1.3);
});

function Space() {
  return <Text>{String(useFloatingTabBarSpace())}</Text>;
}

it('reports no bottom space outside the tabs and the bar space inside', async () => {
  const outside = await render(<Space />);
  expect(outside.getByText('0')).toBeTruthy();
  const inside = await render(
    <BottomTabBarHeightContext.Provider value={floatingTabBarSpace}>
      <Space />
    </BottomTabBarHeightContext.Provider>,
  );
  expect(inside.getByText('94')).toBeTruthy();
});

it.each(['android', 'web'] as const)(
  'clears the floating pill on %s from its reported space',
  async (os) => {
    jest.replaceProperty(Platform, 'OS', os);
    const screen = await render(
      <BottomTabBarHeightContext.Provider value={floatingTabBarSpace}>
        <TabBarClearView testID="page" clearance={62} />
      </BottomTabBarHeightContext.Provider>,
    );
    const page = screen.getByTestId('page');
    expect(page.props.edges).toBeUndefined();
    expect(page).toHaveStyle({ paddingBottom: 62 + floatingTabBarSpace });
  },
);

it('clears the native iOS tab bar with the tab bottom safe area', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  const screen = await render(
    <BottomTabBarHeightContext.Provider value={floatingTabBarSpace}>
      <TabBarClearView testID="page" clearance={62} />
    </BottomTabBarHeightContext.Provider>,
  );
  const page = screen.getByTestId('page');
  expect(page).toHaveStyle({ paddingBottom: 62 });
  expect(page.props.edges).toEqual({
    top: 'off',
    right: 'off',
    bottom: 'additive',
    left: 'off',
  });
});

describe('notices above the native iOS tab bar', () => {
  // A native tab's own safe area ends at the bar: 49 points over the home indicator.
  const tabMetrics = {
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 47, left: 0, right: 0, bottom: 83 },
  };
  function Tab({ focused }: { focused: boolean }) {
    useTabBarNoticeSpace(focused);
    return <Text testID="bottom">{useNoticeBottom()}</Text>;
  }
  const tab = (focused: boolean) => (
    <SafeAreaProvider initialMetrics={tabMetrics}>
      <Tab focused={focused} />
    </SafeAreaProvider>
  );

  it('sits the card 14 points above the bar while the tab is focused on iOS', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const screen = await render(tab(true));
    expect(screen.getByTestId('bottom')).toHaveTextContent(String(83 + 14));
    await screen.rerender(tab(false));
    expect(screen.getByTestId('bottom')).toHaveTextContent(String(83 + 16));
  });

  it.each(['android', 'web'] as const)(
    'leaves %s to the pill, which reports its own space',
    async (os) => {
      jest.replaceProperty(Platform, 'OS', os);
      const screen = await render(tab(true));
      expect(screen.getByTestId('bottom')).toHaveTextContent(String(83 + 16));
    },
  );
});
