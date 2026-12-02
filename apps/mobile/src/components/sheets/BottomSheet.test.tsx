import { act, fireEvent, render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  PanResponder,
  Keyboard,
  Platform,
  ScrollView,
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
  // The sheet makes the grabber's responder first, then the content's.
  let handlers: PanResponderCallbacks = {};
  let grabber: PanResponderCallbacks = {};
  beforeEach(() => {
    handlers = {};
    grabber = {};
    const made: PanResponderCallbacks[] = [];
    const create = PanResponder.create.bind(PanResponder);
    jest.spyOn(PanResponder, 'create').mockImplementation((config) => {
      made.push(config);
      [grabber = {}, handlers = {}] = made.slice(-2);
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
    // The capture phase never claims, so buttons and fields keep their taps.
    expect(
      handlers.onStartShouldSetPanResponderCapture?.(event, gesture(0)),
    ).toBe(false);
    expect(claims(12)).toEqual([true, true]);
    expect(claims(4)).toEqual([false, false]);
    expect(claims(-30)).toEqual([false, false]);
    expect(claims(12, 30)).toEqual([false, false]);
  });

  // A keyboard can leave the content scrolled to its end. A drag down there
  // scrolls the content back, and the sheet stays put until a new touch
  // starts with the content at its top.
  it('leaves a drag that starts on scrolled content to the scroll, even once it reaches the top, and the grabber still drags', async () => {
    const { screen } = await open();
    const scrollTo = (y: number) =>
      fireEvent.scroll(screen.getByTestId('bottom-sheet-scroll'), {
        nativeEvent: { contentOffset: { x: 0, y } },
      });
    const touch = () =>
      handlers.onStartShouldSetPanResponderCapture?.(event, gesture(0));
    const claims = (on = handlers) => [
      on.onMoveShouldSetPanResponder?.(event, gesture(30)),
      on.onMoveShouldSetPanResponderCapture?.(event, gesture(30)),
    ];
    await scrollTo(120);
    // The start check only notes where the touch began. It never claims it.
    expect(touch()).toBe(false);
    expect(claims()).toEqual([false, false]);
    grabber.onStartShouldSetPanResponderCapture?.(event, gesture(0));
    expect(claims(grabber)).toEqual([true, true]);
    await scrollTo(0);
    expect(claims()).toEqual([false, false]);
    expect(touch()).toBe(false);
    expect(claims()).toEqual([true, true]);
  });

  // Anthony's phone: the log sheet dragged only once its field was focused,
  // because an unclaimed touch never reached the move claim.
  it('takes a touch as it lands on the grabber or on content that fits, but not on content that scrolls', async () => {
    const { screen } = await open();
    const scroll = screen.getByTestId('bottom-sheet-scroll');
    const lands = (on = handlers) =>
      on.onStartShouldSetPanResponder?.(event, gesture(0));
    await fireEvent(scroll, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 400 } },
    });
    await fireEvent(scroll, 'contentSizeChange', 390, 300);
    expect(lands()).toBe(true);
    expect(lands(grabber)).toBe(true);
    await fireEvent(scroll, 'contentSizeChange', 390, 600);
    expect(lands()).toBe(false);
    expect(lands(grabber)).toBe(true);
    await fireEvent(scroll, 'contentSizeChange', 390, 300);
    await fireEvent.scroll(scroll, {
      nativeEvent: { contentOffset: { x: 0, y: 40 } },
    });
    expect(lands()).toBe(false);
  });

  it('leaves the sheet where it was after a tap it took', async () => {
    const t = await open();
    expect(await t.drag(0, 2)).toBe(0);
    expect(t.offset()).toBe(0);
    expect(t.onClose).not.toHaveBeenCalled();
  });

  it('follows the finger down and closes once the drag passes 80', async () => {
    const t = await open();
    expect(await t.drag(100)).toBe(100);
    expect(t.onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on a short downward flick', async () => {
    const t = await open();
    await t.drag(30, 0.8);
    expect(t.onClose).toHaveBeenCalledTimes(1);
  });

  // Anthony's phone: a tiny quick drag closed the log sheet.
  it('settles back from a quick nudge shorter than a flick', async () => {
    const t = await open();
    await t.drag(15, 1.2);
    expect(t.offset()).toBe(0);
    expect(t.onClose).not.toHaveBeenCalled();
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
    [23, 2, false],
    [24, 0.5, true],
    [40, 0.4, false],
  ])('a release at %d with speed %d closes: %s', (dy, vy, closes) => {
    expect(releaseCloses(dy, vy)).toBe(closes);
  });
});

// Anthony's phone note on #652: the log sheet is taller than the space left
// above the keyboard, so its end, Log it included, ran under the keyboard.
it.each([
  { reduceMotion: false, animated: true },
  { reduceMotion: true, animated: false },
])(
  'scrolls to its end when the keyboard shortens it, with Reduce Motion $reduceMotion',
  async ({ reduceMotion, animated }) => {
    mockReduceMotion = reduceMotion;
    const scrollToEnd = jest
      .spyOn(ScrollView.prototype, 'scrollToEnd')
      .mockImplementation(() => {});
    try {
      const press = jest.fn();
      const screen = await render(
        inTheme(
          'dark',
          <BottomSheet title="Log an approach" onClose={jest.fn()}>
            <NativeText accessibilityRole="button" onPress={press}>
              Log it
            </NativeText>
          </BottomSheet>,
        ),
      );
      const scroll = screen.getByTestId('bottom-sheet-scroll');
      // The panel caps the sheet at the space above the keyboard, and the
      // content shrinks into it and scrolls instead of running off the end.
      expect(style(scroll)).toMatchObject({ flexGrow: 0, flexShrink: 1 });
      // A tap on the sheet's button works while the keyboard is up.
      expect(scroll).toHaveProp('keyboardShouldPersistTaps', 'handled');
      expect(screen.getByTestId('bottom-sheet-content')).toBeTruthy();

      const layout = (height: number) =>
        fireEvent(scroll, 'layout', {
          nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
        });
      await layout(470);
      expect(scrollToEnd).not.toHaveBeenCalled();
      // The keyboard opens and the sheet's viewport shrinks.
      await layout(400);
      expect(scrollToEnd).toHaveBeenCalledTimes(1);
      expect(scrollToEnd).toHaveBeenLastCalledWith({ animated });
      // The keyboard closes and the viewport grows back: nothing to reveal.
      await layout(470);
      expect(scrollToEnd).toHaveBeenCalledTimes(1);

      await fireEvent.press(screen.getByRole('button', { name: 'Log it' }));
      expect(press).toHaveBeenCalledTimes(1);
    } finally {
      scrollToEnd.mockRestore();
    }
  },
);

it.each([
  { reduceMotion: false, animated: true },
  { reduceMotion: true, animated: false },
])(
  'scrolls its end above the keyboard once the keyboard has opened, with Reduce Motion $reduceMotion',
  async ({ reduceMotion, animated }) => {
    mockReduceMotion = reduceMotion;
    // The keyboard-avoiding view listens too, so each event calls every one.
    const listeners = new Map<string, (() => void)[]>();
    const emit = (event: string) =>
      act(() => listeners.get(event)?.forEach((listener) => listener()));
    let subscribed = 0;
    let removed = 0;
    const listen = Keyboard.addListener.bind(Keyboard);
    const addListener = jest
      .spyOn(Keyboard, 'addListener')
      .mockImplementation((event, callback) => {
        listeners.set(event, [
          ...(listeners.get(event) ?? []),
          callback as () => void,
        ]);
        subscribed += 1;
        const subscription = listen(event, callback);
        const unsubscribe = subscription.remove.bind(subscription);
        jest.spyOn(subscription, 'remove').mockImplementation(() => {
          removed += 1;
          unsubscribe();
        });
        return subscription;
      });
    const scrollToEnd = jest
      .spyOn(ScrollView.prototype, 'scrollToEnd')
      .mockImplementation(() => {});
    try {
      const screen = await render(
        inTheme(
          'dark',
          <BottomSheet title="Log an approach" onClose={jest.fn()}>
            <NativeText accessibilityRole="button">Log it</NativeText>
          </BottomSheet>,
        ),
      );
      const content = () => style(screen.getByTestId('bottom-sheet-content'));
      await fireEvent(screen.getByTestId('bottom-sheet-scroll'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 470 } },
      });
      expect(content().paddingBottom).toBe(34);

      // On iOS the keyboard animates the sheet's frame, so the scroll waits
      // until the keyboard has opened, whatever the layout reported first.
      // The keyboard covers the home indicator, so only a small gap stays.
      await emit('keyboardWillShow');
      expect(content().paddingBottom).toBe(16);
      expect(scrollToEnd).not.toHaveBeenCalled();
      await emit('keyboardDidShow');
      expect(scrollToEnd).toHaveBeenCalledTimes(1);
      expect(scrollToEnd).toHaveBeenLastCalledWith({ animated });

      await emit('keyboardWillHide');
      expect(content().paddingBottom).toBe(34);
      await emit('keyboardDidHide');
      expect(content().paddingBottom).toBe(34);

      await screen.unmount();
      expect(removed).toBe(subscribed);
    } finally {
      scrollToEnd.mockRestore();
      addListener.mockRestore();
    }
  },
);

// Anthony's phone notes on #652: with the keyboard up the sheet rose and was
// hard to leave, and lowering the keyboard by dragging looked choppy. The
// scrim and the sheet's close lower it instead, so a drag on the content
// behaves the same with or without the keyboard.
it.each(['ios', 'android', 'web'] as const)(
  'keeps a content drag from lowering the keyboard on %s',
  async (os) => {
    jest.replaceProperty(Platform, 'OS', os);
    const listeners = new Map<string, (() => void)[]>();
    const emit = (event: string) =>
      act(() => listeners.get(event)?.forEach((listener) => listener()));
    const listen = Keyboard.addListener.bind(Keyboard);
    const addListener = jest
      .spyOn(Keyboard, 'addListener')
      .mockImplementation((event, callback) => {
        listeners.set(event, [
          ...(listeners.get(event) ?? []),
          callback as () => void,
        ]);
        return listen(event, callback);
      });
    try {
      const screen = await render(inTheme('dark', placeSheet()));
      const scroll = () => screen.getByTestId('bottom-sheet-scroll');
      expect(scroll()).not.toHaveProp('keyboardDismissMode');
      // A tap on a chip or button still reaches it with the keyboard up.
      expect(scroll()).toHaveProp('keyboardShouldPersistTaps', 'handled');
      expect(scroll()).toHaveProp('alwaysBounceVertical', false);
      await emit('keyboardWillShow');
      expect(scroll()).not.toHaveProp('keyboardDismissMode');
      expect(scroll()).toHaveProp('alwaysBounceVertical', false);
    } finally {
      addListener.mockRestore();
    }
  },
);

it('lowers the keyboard as it closes, whatever closes it', async () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss');
  try {
    const onClose = jest.fn();
    const screen = await render(inTheme('dark', placeSheet(onClose)));
    expect(dismiss).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('bottom-sheet-scrim', hidden));
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);

    const escape = await render(inTheme('dark', placeSheet()));
    await fireEvent(escape.getByTestId('bottom-sheet'), 'accessibilityEscape');
    expect(dismiss).toHaveBeenCalledTimes(2);

    const back = await render(inTheme('dark', placeSheet()));
    await act(() =>
      back.container
        .queryAll((node) => node.type === 'Modal')[0]!
        .props.onRequestClose(),
    );
    expect(dismiss).toHaveBeenCalledTimes(3);

    const button = await render(
      inTheme(
        'dark',
        <BottomSheet title="Log an approach" onClose={jest.fn()}>
          {({ close }) => (
            <NativeText accessibilityRole="button" onPress={close}>
              Log it
            </NativeText>
          )}
        </BottomSheet>,
      ),
    );
    await fireEvent.press(button.getByRole('button', { name: 'Log it' }));
    expect(dismiss).toHaveBeenCalledTimes(4);
  } finally {
    dismiss.mockRestore();
  }
});
