import { act, fireEvent, render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  PanResponder,
  Text as NativeText,
  StyleSheet,
  type GestureResponderEvent,
  type PanResponderCallbacks,
  type PanResponderGestureState,
} from 'react-native';
import { BottomSheet, releaseCloses } from './BottomSheet';
import { AppearanceContext } from '../../platform/appearance/appearance';
import { themes, type Appearance } from '../../theme/palettes';
import { stopPaint } from '../../theme/stop-paint';
import { fontFamilies } from '../../theme/tokens';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../test-support/svg'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 0, left: 0, right: 0 }),
}));
let mockReduceMotion = true;
jest.mock('../../platform/motion/motion', () => ({
  useReduceMotion: () => mockReduceMotion,
}));
afterEach(() => {
  mockReduceMotion = true;
});

const originalWindow = Dimensions.get('window');
beforeEach(async () => {
  await act(() =>
    Dimensions.set({ window: { ...originalWindow, fontScale: 1 } }),
  );
});
afterEach(
  async () => await act(() => Dimensions.set({ window: originalWindow })),
);

const hidden = { includeHiddenElements: true };
const style = (node: { props: { style?: unknown } }) =>
  StyleSheet.flatten(node.props.style as never) ?? {};

const inTheme = (appearance: Appearance, ui: ReactElement) => (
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

const placeSheet = (onClose = jest.fn()) => (
  <BottomSheet
    title="Where are you?"
    subtitle="Pick a place and the openers change to fit it."
    accessibilityLabel="Choose a place"
    onClose={onClose}
  >
    <NativeText>Chips</NativeText>
  </BottomSheet>
);

// Boards W1S1L-VP2 (navy) and W1S1L-VP2C (cream) draw the sheet.
it.each([
  {
    appearance: 'dark',
    scrim: 'rgba(4, 14, 24, 0.58)',
    fill: ['#183856', '#11293F'],
    edge: 'rgba(249, 239, 232, 0.14)',
    shadow: '0px -18px 40px rgba(2, 10, 18, 0.45)',
    glow: ['rgba(252, 225, 203, 0.2)', 'rgba(252, 225, 203, 0)'],
    grabber: 'rgba(249, 239, 232, 0.28)',
    title: '#F9EFE8',
    subtitle: 'rgba(249, 239, 232, 0.72)',
  },
  {
    appearance: 'light',
    scrim: 'rgba(16, 44, 73, 0.4)',
    fill: ['#FBF4EE', '#F7EDE4'],
    edge: 'rgba(16, 44, 73, 0.1)',
    shadow: '0px -18px 40px rgba(16, 44, 73, 0.18)',
    glow: [
      'rgba(241, 164, 113, 0.46)',
      'rgba(246, 192, 152, 0.26)',
      'rgba(252, 225, 203, 0)',
    ],
    grabber: 'rgba(16, 44, 73, 0.2)',
    title: '#102C49',
    subtitle: '#40546A',
  },
] as const)(
  'draws the $appearance board sheet from its theme roles',
  async ({ appearance, ...expected }) => {
    const screen = await render(inTheme(appearance, placeSheet()));
    expect(
      style(screen.getByTestId('bottom-sheet-scrim', hidden)),
    ).toMatchObject({
      backgroundColor: expected.scrim,
    });
    const panel = screen.getByTestId('bottom-sheet');
    expect(panel).toHaveProp('role', 'dialog');
    expect(panel).toHaveProp('accessibilityLabel', 'Choose a place');
    expect(panel).toHaveProp('aria-modal', true);
    expect(panel).toHaveProp('accessibilityViewIsModal', true);
    expect(style(panel)).toMatchObject({
      backgroundColor: expected.fill[1],
      boxShadow: expected.shadow,
      borderTopLeftRadius: 32,
      borderTopRightRadius: 32,
    });
    const stops = screen
      .getByTestId('bottom-sheet-material', hidden)
      .queryAll((node) => node.type === 'Stop')
      .map((node) => ({
        stopColor: node.props.stopColor,
        stopOpacity: node.props.stopOpacity,
      }));
    expect(stops).toEqual(
      [...expected.fill, ...expected.glow].map((color) => stopPaint(color)),
    );
    expect(style(screen.getByTestId('bottom-sheet-glow', hidden))).toEqual({
      position: 'absolute',
      top: -90,
      left: -40,
      right: -40,
      height: 260,
    });
    expect(
      style(screen.getByTestId('bottom-sheet-edge', hidden)),
    ).toMatchObject({ borderColor: expected.edge, borderTopWidth: 1 });
    expect(style(screen.getByTestId('bottom-sheet-grabber', hidden))).toEqual({
      alignSelf: 'center',
      marginTop: 10,
      width: 40,
      height: 5,
      borderRadius: 9,
      backgroundColor: expected.grabber,
    });
    expect(screen.getByRole('header', { name: 'Where are you?' })).toHaveStyle({
      color: expected.title,
      fontFamily: fontFamilies.display,
      fontSize: 22,
      textAlign: 'center',
    });
    expect(
      screen.getByText('Pick a place and the openers change to fit it.'),
    ).toHaveStyle({
      color: expected.subtitle,
      fontFamily: fontFamilies.medium,
      fontSize: 13.5,
      marginTop: 8,
    });
    expect(screen.getByText('Chips')).toBeTruthy();
    // The boards pad the content 18 24 34 below the grabber.
    expect(style(screen.getByTestId('bottom-sheet-content'))).toMatchObject({
      paddingTop: 18,
      paddingHorizontal: 24,
      paddingBottom: 34,
    });
  },
);

it('closes on a scrim tap, the accessibility escape and a hardware back', async () => {
  const onClose = jest.fn();
  const screen = await render(inTheme('dark', placeSheet(onClose)));
  await fireEvent.press(screen.getByTestId('bottom-sheet-scrim', hidden));
  expect(onClose).toHaveBeenCalledTimes(1);

  const escape = jest.fn();
  const again = await render(inTheme('dark', placeSheet(escape)));
  await fireEvent(again.getByTestId('bottom-sheet'), 'accessibilityEscape');
  expect(escape).toHaveBeenCalledTimes(1);

  const back = jest.fn();
  const third = await render(inTheme('light', placeSheet(back)));
  await act(() =>
    third.container
      .queryAll((node) => node.type === 'Modal')[0]!
      .props.onRequestClose(),
  );
  expect(back).toHaveBeenCalledTimes(1);
});

it('hands its content a close that slides the sheet away first', async () => {
  const onClose = jest.fn();
  const screen = await render(
    inTheme(
      'dark',
      <BottomSheet title="Log an approach" onClose={onClose}>
        {({ close }) => (
          <NativeText accessibilityRole="button" onPress={close}>
            Log it
          </NativeText>
        )}
      </BottomSheet>,
    ),
  );
  expect(screen.getByTestId('bottom-sheet')).toHaveProp(
    'accessibilityLabel',
    'Log an approach',
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Log it' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('slides in over 280 ms and out over 220 ms, hiding the scrim as it leaves', async () => {
  mockReduceMotion = false;
  let finish: ((result: { finished: boolean }) => void) | undefined;
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue({
    start: (callback) => {
      finish = callback;
    },
    stop: jest.fn(),
    reset: jest.fn(),
  });
  try {
    const onClose = jest.fn();
    const screen = await render(inTheme('dark', placeSheet(onClose)));
    const offset = () =>
      (
        style(screen.getByTestId('bottom-sheet')).transform as {
          translateY: number;
        }[]
      )[0]!.translateY;
    expect(offset()).toBeGreaterThan(0);
    await fireEvent(
      screen.container.queryAll((node) => node.type === 'Modal')[0]!,
      'show',
    );
    expect(timing).toHaveBeenCalledTimes(1);
    expect(timing.mock.calls[0]![1]).toMatchObject({
      toValue: 0,
      duration: 280,
    });
    const [, opening] = timing.mock.calls[0]!;
    expect(opening.easing!(0.5)).toBeCloseTo(Easing.out(Easing.cubic)(0.5));
    // The scrim shows for the whole slide in.
    expect(
      style(screen.getByTestId('bottom-sheet-scrim', hidden)).backgroundColor,
    ).toBe('rgba(4, 14, 24, 0.58)');

    await fireEvent.press(screen.getByTestId('bottom-sheet-scrim', hidden));
    expect(timing).toHaveBeenCalledTimes(2);
    const [, closing] = timing.mock.calls[1]!;
    expect(closing).toMatchObject({ duration: 220 });
    expect(closing.toValue).toBeGreaterThan(0);
    expect(closing.easing!(0.5)).toBeCloseTo(Easing.in(Easing.cubic)(0.5));
    expect(
      style(screen.getByTestId('bottom-sheet-scrim', hidden)).backgroundColor,
    ).toBe('transparent');
    expect(onClose).not.toHaveBeenCalled();
    await act(() => finish!({ finished: true }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await screen.unmount();
  } finally {
    timing.mockRestore();
  }
});

it('opens and closes at once with Reduce Motion on', async () => {
  const timing = jest.spyOn(Animated, 'timing');
  try {
    const onClose = jest.fn();
    const screen = await render(inTheme('light', placeSheet(onClose)));
    await fireEvent(
      screen.container.queryAll((node) => node.type === 'Modal')[0]!,
      'show',
    );
    expect(style(screen.getByTestId('bottom-sheet')).transform).toEqual([
      { translateY: 0 },
    ]);
    await fireEvent.press(screen.getByTestId('bottom-sheet-scrim', hidden));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(timing).not.toHaveBeenCalled();
  } finally {
    timing.mockRestore();
  }
});

describe('drag down', () => {
  const event = {} as GestureResponderEvent;
  const gesture = (dy: number, dx = 0, vy = 0) =>
    ({ dx, dy, vx: 0, vy }) as PanResponderGestureState;
  let handlers: PanResponderCallbacks = {};
  beforeEach(() => {
    handlers = {};
    const create = PanResponder.create.bind(PanResponder);
    jest.spyOn(PanResponder, 'create').mockImplementation((config) => {
      handlers = config;
      return create(config);
    });
  });
  afterEach(() => jest.restoreAllMocks());

  const open = async (onClose = jest.fn()) => {
    const screen = await render(inTheme('dark', placeSheet(onClose)));
    await fireEvent(
      screen.container.queryAll((node) => node.type === 'Modal')[0]!,
      'show',
    );
    const offset = () =>
      (
        style(screen.getByTestId('bottom-sheet')).transform as {
          translateY: number;
        }[]
      )[0]!.translateY;
    const drag = async (dy: number, vy = 0) => {
      await act(() => {
        handlers.onPanResponderGrant?.(event, gesture(0));
        handlers.onPanResponderMove?.(event, gesture(dy));
      });
      const during = offset();
      await act(() =>
        handlers.onPanResponderRelease?.(event, gesture(dy, 0, vy)),
      );
      return during;
    };
    return { screen, offset, drag, onClose };
  };

  it('takes only a downward drag, so taps and sideways moves reach the content', async () => {
    await open();
    const claims = (dy: number, dx = 0) => [
      handlers.onMoveShouldSetPanResponder?.(event, gesture(dy, dx)),
      handlers.onMoveShouldSetPanResponderCapture?.(event, gesture(dy, dx)),
    ];
    expect(handlers.onStartShouldSetPanResponder).toBeUndefined();
    expect(claims(12)).toEqual([true, true]);
    expect(claims(4)).toEqual([false, false]);
    expect(claims(-30)).toEqual([false, false]);
    expect(claims(12, 30)).toEqual([false, false]);
  });

  it('follows the finger down and closes once the drag passes 80', async () => {
    const t = await open();
    expect(await t.drag(100)).toBe(100);
    expect(t.onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on a short downward flick', async () => {
    const t = await open();
    await t.drag(20, 0.8);
    expect(t.onClose).toHaveBeenCalledTimes(1);
  });

  it('settles back on a short slow drag and never rises above its rest', async () => {
    const t = await open();
    expect(await t.drag(40)).toBe(40);
    expect(t.offset()).toBe(0);
    expect(await t.drag(-50)).toBe(0);
    expect(t.offset()).toBe(0);
    expect(t.onClose).not.toHaveBeenCalled();
  });

  it('slides back over 180 ms with motion on, and away like any close', async () => {
    mockReduceMotion = false;
    const timing = jest.spyOn(Animated, 'timing').mockImplementation(
      (value, config) =>
        ({
          start: (done?: (result: { finished: boolean }) => void) => {
            (value as Animated.Value).setValue(config.toValue as number);
            done?.({ finished: true });
          },
          stop: jest.fn(),
          reset: jest.fn(),
        }) as unknown as Animated.CompositeAnimation,
    );
    const t = await open();
    timing.mockClear();
    await t.drag(40);
    expect(timing).toHaveBeenCalledTimes(1);
    expect(timing.mock.calls[0]![1]).toMatchObject({
      toValue: 0,
      duration: 180,
    });
    expect(t.onClose).not.toHaveBeenCalled();
    await t.drag(120);
    expect(timing.mock.calls[1]![1]).toMatchObject({ duration: 220 });
    expect(t.onClose).toHaveBeenCalledTimes(1);
  });

  // A drag that stopped the slide away left the sheet up with no way to close it.
  it.each(['before', 'during'])(
    'leaves a closing slide alone when a drag starts %s it, so the sheet still goes',
    async (when) => {
      mockReduceMotion = false;
      const held: ((result: { finished: boolean }) => void)[] = [];
      const timing = jest.spyOn(Animated, 'timing').mockImplementation(
        (value, config) =>
          ({
            start: (done?: (result: { finished: boolean }) => void) => {
              if (config.duration === 220) {
                if (done) held.push(done);
                return;
              }
              (value as Animated.Value).setValue(config.toValue as number);
              done?.({ finished: true });
            },
            stop: jest.fn(),
            reset: jest.fn(),
          }) as unknown as Animated.CompositeAnimation,
      );
      const t = await open();
      const scrim = t.screen.getByTestId('bottom-sheet-scrim', hidden);
      const stop = jest.spyOn(Animated.Value.prototype, 'stopAnimation');
      if (when === 'during')
        await act(() => {
          handlers.onPanResponderGrant?.(event, gesture(0));
          handlers.onPanResponderMove?.(event, gesture(40));
        });
      await fireEvent.press(scrim);
      expect(held).toHaveLength(1);
      timing.mockClear();
      stop.mockClear();
      expect(handlers.onMoveShouldSetPanResponder?.(event, gesture(30))).toBe(
        false,
      );
      expect(
        handlers.onMoveShouldSetPanResponderCapture?.(event, gesture(30)),
      ).toBe(false);
      await act(() => {
        if (when === 'before')
          handlers.onPanResponderGrant?.(event, gesture(0));
        handlers.onPanResponderMove?.(event, gesture(50));
        handlers.onPanResponderRelease?.(event, gesture(50));
        handlers.onPanResponderTerminate?.(event, gesture(50));
      });
      expect(stop).not.toHaveBeenCalled();
      expect(timing).not.toHaveBeenCalled();
      expect(t.onClose).not.toHaveBeenCalled();
      await act(() => held[0]!({ finished: true }));
      expect(t.onClose).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    [79, 0, false],
    [80, 0, true],
    [6, 2, false],
    [7, 0.5, true],
    [40, 0.4, false],
  ])('a release at %d with speed %d closes: %s', (dy, vy, closes) => {
    expect(releaseCloses(dy, vy)).toBe(closes);
  });
});
