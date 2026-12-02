import { act, fireEvent, render } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import {
  Animated,
  Keyboard,
  PanResponder,
  StyleSheet,
  type GestureResponderEvent,
  type PanResponderCallbacks,
  type PanResponderGestureState,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import type { ProgressEntry } from '../types';
import { DaySheet } from './DaySheet';

jest.mock('../../../platform/motion/motion', () => ({
  useReduceMotion: () => false,
}));
jest.mock('./entries/useEntryMotion', () =>
  jest.requireActual('./entries/useEntryMotion.ts'),
);

const event = {} as GestureResponderEvent;
const gesture = (dy = 0) => ({ dy, dx: 0, vy: 0 }) as PanResponderGestureState;
const layout = (height: number) => ({
  nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
});
const entries: ProgressEntry[] = Array.from({ length: 41 }, (_, index) => ({
  attemptId: `synthetic-drag-attempt-${index}`,
  instruction: `Synthetic challenge ${index + 1}`,
  venue: 'streets',
  startedAt: '2026-10-10T16:00:00Z',
  timeZone: 'UTC',
  reflectionStatus: 'none',
  feeling: null,
  reflectionText: null,
}));

async function setup(beforeClose?: (work: () => void) => void) {
  let handlers: PanResponderCallbacks = {};
  let headerHandlers: PanResponderCallbacks = {};
  const createResponder = PanResponder.create.bind(PanResponder);
  jest.spyOn(PanResponder, 'create').mockImplementation((config) => {
    // The hook makes the header's responder first, then the top bar's.
    headerHandlers = handlers;
    handlers = config;
    return createResponder(config);
  });
  jest
    .spyOn(
      require('react-native') as typeof import('react-native'),
      'useWindowDimensions',
    )
    .mockReturnValue({ width: 390, height: 900, scale: 3, fontScale: 1 });
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
  const exits: {
    from: number;
    finish: () => void;
    config: Animated.TimingAnimationConfig;
  }[] = [];
  jest.spyOn(Animated, 'timing').mockImplementation((value, config) => ({
    start: (callback?: (result: { finished: boolean }) => void) => {
      const animated = value as Animated.Value;
      const finish = () => {
        animated.setValue(config.toValue as number);
        callback?.({ finished: true });
      };
      // The slide away is the one timing that runs to the window's bottom.
      if (config.toValue === 900) {
        let from = 0;
        animated.stopAnimation((position) => {
          from = position;
        });
        exits.push({ from, finish, config });
      } else finish();
    },
    stop: jest.fn(),
    reset: jest.fn(),
  }));
  const onClose = jest.fn();
  const props: ComponentProps<typeof DaySheet> = {
    date: '2026-10-10',
    day: { date: '2026-10-10', totalReps: 41, entries },
    loading: false,
    error: false,
    loadMoreError: false,
    hasMore: false,
    loadingMore: false,
    fetching: false,
    onClose,
    onEditReflection: () => {},
    beforeClose,
  };
  const sheet = (overrides: Partial<typeof props> = {}) => (
    <SafeAreaInsetsContext.Provider
      value={{ top: 40, bottom: 20, left: 0, right: 0 }}
    >
      <DaySheet {...props} {...overrides} />
    </SafeAreaInsetsContext.Provider>
  );
  const screen = await render(sheet());
  await fireEvent(screen.getByTestId('day-sheet-panel'), 'layout', layout(360));
  await fireEvent(
    screen.getByTestId('day-sheet-measure'),
    'layout',
    layout(860),
  );
  await fireEvent(
    screen.getByTestId('day-sheet-header'),
    'layout',
    layout(140),
  );
  await fireEvent(screen.getByRole('button', { name: /Rep 1\./ }), 'layout', {
    nativeEvent: { layout: { x: 0, y: 13, width: 320, height: 75 } },
  });
  await fireEvent(
    screen.getByTestId('day-sheet-entry-list'),
    'layout',
    layout(500),
  );
  await fireEvent(
    screen.getByTestId('day-sheet-entry-list'),
    'contentSizeChange',
    390,
    1000,
  );
  const panelHeight = () =>
    StyleSheet.flatten(screen.getByTestId('day-sheet-size').props.style)
      .height as number;
  const panelTop = () => {
    const offset = StyleSheet.flatten(
      screen.getByTestId('day-sheet-panel').props.style,
    ).transform[0].translateY as number;
    return 900 - 20 - panelHeight() + offset;
  };
  const beginDrag = async (dy: number) =>
    act(() => {
      handlers.onPanResponderGrant?.(event, gesture());
      handlers.onPanResponderMove?.(event, gesture(dy));
    });
  const moveDrag = async (dy: number) =>
    act(() => handlers.onPanResponderMove?.(event, gesture(dy)));
  const releaseDrag = async (dy: number) =>
    act(() => handlers.onPanResponderRelease?.(event, gesture(dy)));
  /** Drags far down, comes back up to the minimum height and lets go there. */
  const shrinkToMinimum = async () => {
    const start = panelHeight();
    await beginDrag(2000);
    const back = start - panelHeight();
    await act(() => handlers.onPanResponderMove?.(event, gesture(back)));
    await releaseDrag(back);
  };
  const panelOffset = () =>
    StyleSheet.flatten(screen.getByTestId('day-sheet-panel').props.style)
      .transform[0].translateY as number;
  const cleanup = async () => screen.unmount();
  return {
    screen,
    exits,
    onClose,
    panelHeight,
    panelTop,
    beginDrag,
    moveDrag,
    releaseDrag,
    shrinkToMinimum,
    panelOffset,
    headerHandlers: () => headerHandlers,
    rerender: (overrides: Partial<typeof props>) =>
      screen.rerender(sheet(overrides)),
    cleanup,
  };
}

// A drag's speed comes from Date.now, so it stays still unless a test moves it.
beforeEach(() => jest.spyOn(Date, 'now').mockReturnValue(0));
afterEach(() => jest.restoreAllMocks());

it.each([
  ['offline', { day: undefined, connectionRequired: true }, 450],
  ['loading', { day: undefined, loading: true }, 340],
  ['initial error', { day: undefined, error: true }, 450],
  ['offline with retained day data', { connectionRequired: true }, 450],
] satisfies [string, Partial<ComponentProps<typeof DaySheet>>, number][])(
  'forgets list measurements when the same date becomes %s and measures restored entries afresh',
  async (_state, overrides, fallbackHeight) => {
    const t = await setup();
    expect(t.panelHeight()).toBe(580);
    await t.rerender(overrides);
    expect(t.screen.queryByTestId('day-sheet-entry-list')).toBeNull();
    expect(t.panelHeight()).toBe(fallbackHeight);
    await t.shrinkToMinimum();
    expect(t.panelHeight()).toBe(340);

    await t.rerender({
      day: { date: '2026-10-10', totalReps: 3, entries: entries.slice(0, 3) },
    });
    await fireEvent(
      t.screen.getByRole('button', { name: /Rep 1\./ }),
      'layout',
      { nativeEvent: { layout: { x: 0, y: 13, width: 320, height: 75 } } },
    );
    await fireEvent(
      t.screen.getByTestId('day-sheet-entry-list'),
      'contentSizeChange',
      390,
      300,
    );
    await fireEvent(
      t.screen.getByRole('adjustable', { name: 'Resize day details' }),
      'accessibilityAction',
      { nativeEvent: { actionName: 'increment' } },
    );
    expect(t.panelHeight()).toBe(452);
    expect(t.screen.getAllByRole('button', { name: /Rep \d+\./ })).toHaveLength(
      3,
    );
    expect(t.onClose).not.toHaveBeenCalled();
    await t.cleanup();
  },
);

it.each(['default', 'expanded'] as const)(
  'resizes from the %s height and keeps the released height without requesting dismissal',
  async (position) => {
    const guard = jest.fn((work: () => void) => work());
    const t = await setup(guard);
    if (position === 'expanded')
      await fireEvent(
        t.screen.getByRole('adjustable', { name: 'Resize day details' }),
        'accessibilityAction',
        { nativeEvent: { actionName: 'activate' } },
      );
    const initialHeight = t.panelHeight();
    await t.beginDrag(120);
    expect(t.panelHeight()).toBe(initialHeight - 120);
    await t.releaseDrag(120);
    expect(t.panelHeight()).toBe(initialHeight - 120);
    await t.shrinkToMinimum();
    const minimumHeight = t.panelHeight();
    expect(minimumHeight).toBeGreaterThan(140);
    expect(minimumHeight).toBeLessThan(initialHeight - 120);
    expect(t.panelOffset()).toBe(0);
    expect(guard).not.toHaveBeenCalled();
    expect(t.exits).toHaveLength(0);
    expect(t.onClose).not.toHaveBeenCalled();
    expect(t.screen.getAllByRole('button', { name: /Rep \d+\./ })).toHaveLength(
      8,
    );
    await t.cleanup();
  },
);

it.each(['overlay', 'escape'] as const)(
  'preserves the dirty-close guard for the %s after resizing',
  async (control) => {
    let authorize: (() => void) | undefined;
    const guard = jest.fn((work: () => void) => {
      authorize = work;
    });
    const t = await setup(guard);
    await t.beginDrag(120);
    await t.releaseDrag(120);
    const resizedTop = t.panelTop();
    if (control === 'overlay')
      await fireEvent.press(t.screen.getByTestId('day-sheet-backdrop'));
    else
      await fireEvent(
        t.screen.container.queryAll(
          (node) => node.props.accessibilityViewIsModal === true,
        )[0]!,
        'accessibilityEscape',
      );
    expect(guard).toHaveBeenCalledTimes(1);
    expect(t.exits).toHaveLength(0);
    expect(t.panelTop()).toBe(resizedTop);
    expect(t.onClose).not.toHaveBeenCalled();
    expect(authorize).toBeDefined();
    await act(() => authorize!());
    expect(t.exits).toHaveLength(1);
    expect(t.exits[0]!.from).toBe(0);
    expect(t.panelTop()).toBe(resizedTop);
    await act(() => t.exits[0]!.finish());
    expect(t.onClose).toHaveBeenCalledTimes(1);
    await t.cleanup();
  },
);

it('sets the drag floor from the complete first summary row and its padding', async () => {
  const t = await setup();
  const first = t.screen.getByRole('button', { name: /Rep 1\./ });
  await fireEvent(first, 'layout', {
    nativeEvent: { layout: { x: 0, y: 13, width: 320, height: 64 } },
  });
  await t.shrinkToMinimum();
  expect(t.panelHeight()).toBe(140 + 12 + 13 + 64 + 20);
  await fireEvent(first, 'layout', {
    nativeEvent: { layout: { x: 0, y: 13, width: 250, height: 108 } },
  });
  expect(t.panelHeight()).toBe(140 + 12 + 13 + 108 + 20);
  expect(t.onClose).not.toHaveBeenCalled();
  await t.cleanup();
});

it('connects accessible resizing to expansion and minimum height without closing', async () => {
  const guard = jest.fn((work: () => void) => work());
  const t = await setup(guard);
  const handle = () =>
    t.screen.getByRole('adjustable', { name: 'Resize day details' });
  const compactTop = t.panelTop();
  expect(handle().props.accessibilityState.expanded).toBe(false);
  await fireEvent(handle(), 'accessibilityAction', {
    nativeEvent: { actionName: 'activate' },
  });
  const expandedTop = t.panelTop();
  expect(expandedTop).toBeLessThan(compactTop);
  expect(handle().props.accessibilityState.expanded).toBe(true);
  await fireEvent(handle(), 'accessibilityAction', {
    nativeEvent: { actionName: 'decrement' },
  });
  const minimumTop = t.panelTop();
  expect(minimumTop).toBeGreaterThanOrEqual(compactTop);
  expect(handle().props.accessibilityState.expanded).toBe(false);
  expect(guard).not.toHaveBeenCalled();
  await fireEvent(handle(), 'accessibilityAction', {
    nativeEvent: { actionName: 'increment' },
  });
  expect(t.panelTop()).toBe(expandedTop);
  await fireEvent(handle(), 'accessibilityAction', {
    nativeEvent: { actionName: 'activate' },
  });
  expect(t.panelTop()).toBe(minimumTop);
  await fireEvent(handle(), 'accessibilityAction', {
    nativeEvent: { actionName: 'decrement' },
  });
  expect(t.panelTop()).toBe(minimumTop);
  expect(guard).not.toHaveBeenCalled();
  expect(t.exits).toHaveLength(0);
  expect(t.onClose).not.toHaveBeenCalled();
  await t.cleanup();
});

it('toggles the native adjustable handle on repeated taps without dismissing the sheet', async () => {
  const t = await setup();
  const handle = () =>
    t.screen.getByRole('adjustable', { name: 'Resize day details' });
  const compactTop = t.panelTop();
  await t.beginDrag(0);
  await t.releaseDrag(0);
  expect(t.panelTop()).toBeLessThan(compactTop);
  expect(handle().props.accessibilityState.expanded).toBe(true);
  await t.beginDrag(0);
  await t.releaseDrag(0);
  expect(t.panelTop()).toBeGreaterThanOrEqual(compactTop);
  expect(handle().props.accessibilityState.expanded).toBe(false);
  expect(t.onClose).not.toHaveBeenCalled();
  expect(t.exits).toHaveLength(0);
  await t.cleanup();
});

it.each([
  ['top bar', false],
  ['day header', true],
] as const)(
  'closes from the %s when dragged 80 past the minimum height',
  async (_area, header) => {
    const t = await setup();
    const handlers = header ? t.headerHandlers() : undefined;
    const minimum = 140 + 12 + 13 + 75 + 20;
    const start = t.panelHeight();
    const pull = start - minimum + 80;
    if (handlers) {
      // The header claims as the finger lands, as the top bar does.
      expect(handlers.onStartShouldSetPanResponder?.(event, gesture())).toBe(
        true,
      );
      await act(() => {
        handlers.onPanResponderGrant?.(event, gesture());
        handlers.onPanResponderMove?.(event, gesture(pull));
      });
    } else await t.beginDrag(pull);
    expect(t.panelHeight()).toBe(minimum);
    expect(t.panelOffset()).toBe(80);
    if (handlers)
      await act(() => handlers.onPanResponderRelease?.(event, gesture(pull)));
    else await t.releaseDrag(pull);
    expect(t.exits).toHaveLength(1);
    expect(t.exits[0]!.from).toBe(80);
    await act(() => t.exits[0]!.finish());
    expect(t.onClose).toHaveBeenCalledTimes(1);
    await t.cleanup();
  },
);

it('leaves the sheet as it was after a tap on the day header', async () => {
  const t = await setup();
  const handlers = t.headerHandlers();
  const start = t.panelHeight();
  await act(() => {
    handlers.onPanResponderGrant?.(event, gesture());
    handlers.onPanResponderRelease?.(event, gesture());
  });
  expect(t.panelHeight()).toBe(start);
  expect(t.panelOffset()).toBe(0);
  expect(t.exits).toHaveLength(0);
  await t.cleanup();
});

it('slides back from a short pull past the minimum', async () => {
  const t = await setup();
  const minimum = 140 + 12 + 13 + 75 + 20;
  const pull = t.panelHeight() - minimum + 79;
  await t.beginDrag(pull);
  expect(t.panelOffset()).toBe(79);
  await t.releaseDrag(pull);
  expect(t.panelOffset()).toBe(0);
  expect(t.panelHeight()).toBe(minimum);
  expect(t.exits).toHaveLength(0);
  await t.cleanup();
});

it('closes on a fast swipe down from its resting height, and only resizes on a slow one', async () => {
  let time = 1000;
  jest.mocked(Date.now).mockImplementation(() => time);
  const t = await setup();
  const start = t.panelHeight();
  await t.beginDrag(0);
  time += 200;
  await t.moveDrag(40);
  time += 40;
  await t.releaseDrag(40);
  expect(t.exits).toHaveLength(0);
  expect(t.panelHeight()).toBe(start - 40);
  await t.beginDrag(0);
  time += 30;
  await t.moveDrag(40);
  time += 10;
  await t.releaseDrag(40);
  expect(t.exits).toHaveLength(1);
  await t.cleanup();
});

// Anthony's phone: a fast swipe moved the sheet a little, then a second,
// separate slide closed it (2026-12-02).
it('slides away at the swipe speed from the height the finger left it', async () => {
  let time = 1000;
  jest.mocked(Date.now).mockImplementation(() => time);
  const t = await setup();
  const start = t.panelHeight();
  await t.beginDrag(0);
  time += 20;
  await t.moveDrag(60);
  const timing = jest.mocked(Animated.timing);
  timing.mockClear();
  await t.releaseDrag(60);
  expect(t.exits).toHaveLength(1);
  // The height stays put rather than settling while the sheet slides.
  expect(timing).toHaveBeenCalledTimes(1);
  expect(t.panelHeight()).toBe(start - 60);
  const { config, from } = t.exits[0]!;
  const distance = 900 - from;
  const step = 0.001;
  const startSpeed =
    (config.easing!(step) * distance) / (step * config.duration!);
  expect(startSpeed).toBeCloseTo(3, 1);
  await t.cleanup();
});

it('keeps the dirty-close guard for a drag past the minimum and slides back when it refuses', async () => {
  let authorize: (() => void) | undefined;
  const guard = jest.fn((work: () => void) => {
    authorize = work;
  });
  const t = await setup(guard);
  await t.beginDrag(2000);
  await t.releaseDrag(2000);
  expect(guard).toHaveBeenCalledTimes(1);
  expect(t.exits).toHaveLength(0);
  expect(t.panelOffset()).toBe(0);
  await act(() => authorize!());
  expect(t.exits).toHaveLength(1);
  await act(() => t.exits[0]!.finish());
  expect(t.onClose).toHaveBeenCalledTimes(1);
  await t.cleanup();
});
