import { act, render, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Platform } from 'react-native';
import {
  cancelAnimation,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { AppLoadingScreen } from './AppLoadingScreen';
import { gPenLength, oPenLength } from './go-mark';
import { penCycleMs } from './pen-loop';
import { colors } from '../../theme/tokens';
import { themes } from '../../theme/palettes';
import {
  AppearanceContext,
  type AppearancePreferences,
} from '../../platform/appearance/appearance';
import {
  MotionContext,
  type MotionPreferences,
} from '../../platform/motion/motion';

// The UI thread is the seam: each shared value records what JS sets on it,
// and `mockProgress.now` is the frame the UI thread is on.
type Shared = { now: number; get: () => number; set: (next: unknown) => void };
let mockProgress: Shared;
jest.mock('react-native-reanimated', () => {
  const { createElement, useRef } = require('react');
  // Animated shapes render as plain host elements with their animated props
  // applied, so a test reads the frame the UI thread would draw.
  const createAnimatedComponent = () =>
    function AnimatedShape({
      animatedProps,
      ...props
    }: {
      animatedProps?: object;
    }) {
      return createElement('AnimatedShape', { ...props, ...animatedProps });
    };
  return {
    __esModule: true,
    default: { createAnimatedComponent },
    useSharedValue: (initial: number) => {
      const ref = useRef(null);
      if (!ref.current) {
        const shared: Shared = {
          now: initial,
          get: () => shared.now,
          set: (next) => {
            if (typeof next === 'number') shared.now = next;
          },
        };
        ref.current = shared;
        mockProgress = shared;
      }
      return ref.current;
    },
    useAnimatedProps: (read: () => unknown) => read(),
    cancelAnimation: jest.fn(),
    withRepeat: jest.fn((animation: unknown) => animation),
    withTiming: jest.fn((to: number, config: unknown) => ({ to, config })),
    Easing: { linear: 'linear' },
  };
});

const motion = (reduceMotion: boolean): MotionPreferences => ({
  reduceMotion,
  systemReduced: false,
  loading: false,
  saving: false,
  error: null,
  setReduced: async () => {},
});
const appearance = (name: 'light' | 'dark'): AppearancePreferences => ({
  ...themes[name],
  loading: false,
  saving: false,
  error: null,
  setAppearance: async () => {},
});
const inApp = (
  ui: ReactElement,
  { reduceMotion = false, theme = 'dark' as 'light' | 'dark' } = {},
) => (
  <MotionContext.Provider value={motion(reduceMotion)}>
    <AppearanceContext.Provider value={appearance(theme)}>
      {ui}
    </AppearanceContext.Provider>
  </MotionContext.Provider>
);
const loops = () =>
  jest.mocked(withRepeat).mock.calls.filter(([, count]) => count === -1).length;
const finishing = () =>
  jest.mocked(withTiming).mock.results.at(-1)!.value as {
    to: number;
    config: { duration: number };
  };

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.replaceProperty(Platform, 'OS', 'ios');
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('announces one busy loading element and draws no visible copy', async () => {
  const screen = await render(inApp(<AppLoadingScreen />));
  const loading = screen.getByRole('progressbar', { name: 'Loading JustGO' });
  expect(loading.props.accessibilityState.busy).toBe(true);
  expect(screen.queryByText(/JustGO/i)).toBeNull();
  await screen.rerender(inApp(<AppLoadingScreen label="Loading saved data" />));
  expect(
    screen.getByRole('progressbar', { name: 'Loading saved data' }),
  ).toBeTruthy();
  expect(screen.queryByText('Loading saved data')).toBeNull();
});

it('draws the navy theme as the cream mark on the navy gradient', async () => {
  const screen = await render(inApp(<AppLoadingScreen />, { theme: 'dark' }));
  expect(screen.getByRole('progressbar')).toHaveStyle({
    backgroundColor: themes.dark.colors.background,
  });
  expect(screen.getByTestId('loading-ground')).toBeTruthy();
  for (const part of ['g', 'o'])
    expect(screen.getByTestId(`loading-mark-${part}`).props.stroke).toBe(
      colors.cream,
    );
  expect(themes.dark.colors.backgroundGradient).toEqual([
    '#1A3B5B',
    '#142F46',
    '#0B2133',
  ]);
});

it('paints the mark above the navy gradient, which web stacks over unpositioned siblings', async () => {
  const screen = await render(inApp(<AppLoadingScreen />, { theme: 'dark' }));
  const canvas = screen.getByRole('progressbar');
  // Web paints an absolute box above earlier and unpositioned boxes, so the
  // mark must be a positioned layer after the ground.
  expect(
    canvas.children.map((layer) =>
      typeof layer === 'string' ? layer : layer.props.testID,
    ),
  ).toEqual(['loading-ground', 'loading-mark-layer']);
  expect(screen.getByTestId('loading-ground')).toHaveStyle({
    position: 'absolute',
  });
  expect(screen.getByTestId('loading-mark-layer')).toHaveStyle({
    position: 'relative',
  });
  expect(
    within(screen.getByTestId('loading-mark-layer')).getByTestId(
      'loading-mark',
    ),
  ).toBeTruthy();
});

it('draws the cream theme as the navy mark on flat cream, like the native splash', async () => {
  const screen = await render(inApp(<AppLoadingScreen />, { theme: 'light' }));
  expect(screen.getByRole('progressbar')).toHaveStyle({
    backgroundColor: colors.cream,
  });
  expect(screen.queryByTestId('loading-ground')).toBeNull();
  expect(screen.getByTestId('loading-mark-o').props.stroke).toBe(colors.navy);
  expect(colors.navy).toBe('#142F46');
});

it('loops the pen stroke forever on the UI thread, starting on the whole mark', async () => {
  const screen = await render(inApp(<AppLoadingScreen />));
  expect(loops()).toBe(1);
  expect(withTiming).toHaveBeenCalledWith(1, {
    duration: penCycleMs,
    easing: 'linear',
  });
  const g = screen.getByTestId('loading-mark-g');
  expect(g.props.strokeDasharray).toEqual([gPenLength, gPenLength]);
  expect(g.props.strokeDashoffset).toBe(0);
  expect(screen.getByTestId('loading-mark-o').props.strokeDasharray).toEqual([
    oPenLength,
    oPenLength,
  ]);
  expect(screen.getByTestId('loading-mark-cap').props.opacity).toBe(1);
  await screen.unmount();
  expect(cancelAnimation).toHaveBeenCalledWith(mockProgress);
});

it.each([
  ['Reduce Motion', (ui: ReactElement) => inApp(ui, { reduceMotion: true })],
  ['no motion provider yet', (ui: ReactElement) => ui],
  [
    'web',
    (ui: ReactElement) => {
      jest.replaceProperty(Platform, 'OS', 'web');
      return inApp(ui);
    },
  ],
])('shows the still mark with no loop under %s', async (_case, wrap) => {
  const onFinished = jest.fn();
  const screen = await render(wrap(<AppLoadingScreen />));
  expect(loops()).toBe(0);
  expect(screen.getByTestId('loading-mark-g').props.strokeDashoffset).toBe(0);
  await screen.rerender(
    wrap(<AppLoadingScreen finishing onFinished={onFinished} />),
  );
  expect(onFinished).toHaveBeenCalledTimes(1);
});

it.each([0, 0.06, 0.1, 0.95])(
  'hands off at once when startup is ready on a whole-mark frame (%s)',
  async (frame) => {
    const onFinished = jest.fn();
    const screen = await render(inApp(<AppLoadingScreen />));
    mockProgress.now = frame;
    jest.mocked(withTiming).mockClear();
    await screen.rerender(
      inApp(<AppLoadingScreen finishing onFinished={onFinished} />),
    );
    expect(cancelAnimation).toHaveBeenCalledWith(mockProgress);
    expect(withTiming).not.toHaveBeenCalled();
    expect(mockProgress.now).toBe(0);
    expect(onFinished).toHaveBeenCalledTimes(1);
  },
);

it('finishes a cycle caught mid-stroke at double speed before it hands off, and only once', async () => {
  const onFinished = jest.fn();
  const screen = await render(inApp(<AppLoadingScreen />));
  mockProgress.now = 0.5;
  await screen.rerender(
    inApp(<AppLoadingScreen finishing onFinished={onFinished} />),
  );
  const rest = finishing();
  expect(rest.to).toBe(1);
  expect(rest.config).toEqual({ duration: penCycleMs / 4, easing: 'linear' });
  // Readiness flickering mid-finish neither restarts the loop nor drops the hand-off.
  jest.mocked(withRepeat).mockClear();
  await screen.rerender(inApp(<AppLoadingScreen onFinished={onFinished} />));
  await act(() => jest.advanceTimersByTime(penCycleMs / 4 - 1));
  expect(onFinished).not.toHaveBeenCalled();
  await act(() => jest.advanceTimersByTime(1));
  expect(onFinished).toHaveBeenCalledTimes(1);
  await screen.rerender(
    inApp(<AppLoadingScreen finishing onFinished={onFinished} />),
  );
  await act(() => jest.runOnlyPendingTimers());
  expect(loops()).toBe(0);
  expect(onFinished).toHaveBeenCalledTimes(1);
});

it('drops a pending hand-off when the screen goes away', async () => {
  const onFinished = jest.fn();
  const screen = await render(inApp(<AppLoadingScreen />));
  mockProgress.now = 0.3;
  await screen.rerender(
    inApp(<AppLoadingScreen finishing onFinished={onFinished} />),
  );
  await screen.unmount();
  await act(() => jest.runOnlyPendingTimers());
  expect(onFinished).not.toHaveBeenCalled();
});
