import { act, fireEvent, render, within } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';
import { cancelAnimation, withTiming } from 'react-native-reanimated';
import { OpenerStage } from './OpenerStage';
import {
  openerMotion,
  releaseExit,
  releaseSlope,
  swipedUp,
} from './opener-motion';
import { themes } from '../../../theme/palettes';
import { AppearanceContext } from '../../../platform/appearance/appearance';

type PanEvent = { translationY: number; velocityY: number; canceled?: boolean };
type GestureConfig = {
  enabled?: boolean;
  numberOfTaps?: number;
  onUpdate?: (event: PanEvent) => void;
  onDeactivate?: (event: PanEvent) => void;
  onFinalize?: (event: PanEvent) => void;
};
let mockPan: GestureConfig = {};
let mockTap: GestureConfig = {};
jest.mock('react-native-gesture-handler', () => ({
  usePanGesture: (config: GestureConfig) => {
    mockPan = config;
    return { config };
  },
  useTapGesture: (config: GestureConfig) => {
    mockTap = config;
    return { config };
  },
  useCompetingGestures: (...gestures: unknown[]) => ({ gestures }),
  // Each detector marks the area its gestures cover.
  GestureDetector: ({
    gesture,
    children,
  }: {
    gesture: {
      config?: GestureConfig;
      gestures?: { config?: GestureConfig }[];
    };
    children: React.ReactNode;
  }) => {
    const { View } = require('react-native');
    const taps = [gesture, ...(gesture.gestures ?? [])].some(
      (g) => g.config?.numberOfTaps === 2,
    );
    return (
      <View testID={taps ? 'double-tap-area' : 'gesture-area'}>{children}</View>
    );
  },
}));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const { useRef } = require('react');
  return {
    __esModule: true,
    default: { View },
    useSharedValue: (initial: unknown) => {
      const ref = useRef(null);
      if (!ref.current) {
        let value = initial;
        ref.current = {
          get: () => value,
          set: (next: unknown) => {
            value = next;
          },
        };
      }
      return ref.current;
    },
    useAnimatedStyle: () => ({}),
    cancelAnimation: jest.fn(),
    Easing: { bezier: () => 0, out: () => 0, quad: 0 },
    withTiming: jest.fn(
      (to: unknown, _config: unknown, callback?: (done: boolean) => void) => {
        callback?.(true);
        return to;
      },
    ),
  };
});
// Set to a list to hold JavaScript-thread calls until the test runs them.
let mockQueuedOnRN: (() => void)[] | null = null;
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (
    callback: (...mockArgs: unknown[]) => void,
    ...args: unknown[]
  ) => {
    if (mockQueuedOnRN) mockQueuedOnRN.push(() => callback(...args));
    else callback(...args);
  },
}));
jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../test-support/svg'),
);
const mockFeedback = jest.fn();
jest.mock('../../../platform/haptics/haptics', () => ({
  useHapticFeedback: () => mockFeedback,
}));
let mockReduceMotion = false;
jest.mock('../../../platform/motion/motion', () => ({
  useReduceMotion: () => mockReduceMotion,
}));
beforeEach(() => {
  mockReduceMotion = false;
  mockQueuedOnRN = null;
  mockPan = {};
  mockTap = {};
  mockFeedback.mockClear();
  jest.mocked(withTiming).mockClear();
});

const cards = [
  { id: '1', text: 'Say hello.' },
  { id: '2', text: 'Ask a question.' },
];
const accept = 'Double tap to accept';
const skip = 'Swipe up to skip';
const base = {
  venue: 'cafe' as const,
  label: 'Cafe',
  onChangePlace: () => {},
};

it('shows one opener with its place pill and the two gestures', async () => {
  const onChangePlace = jest.fn();
  const screen = await render(
    <OpenerStage
      {...base}
      cards={cards}
      turn={0}
      onAction={async () => {}}
      onChangePlace={onChangePlace}
    />,
  );
  expect(screen.getByLabelText('Cafe opener')).toBeTruthy();
  expect(screen.getByText('Say hello.')).toBeTruthy();
  // Only the front opener is on the page.
  expect(screen.queryByText('Ask a question.')).toBeNull();
  expect(screen.getByLabelText('Gestures')).toBeTruthy();
  expect(screen.getByRole('button', { name: accept })).toBeEnabled();
  expect(screen.getByRole('button', { name: skip })).toBeEnabled();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Place: Cafe. Change place' }),
  );
  expect(onChangePlace).toHaveBeenCalledTimes(1);
  expect(mockTap.numberOfTaps).toBe(2);
});

it('keeps the gesture hints out of the double tap, so a hint tap never counts toward an accept', async () => {
  const screen = await render(
    <OpenerStage {...base} cards={cards} turn={0} onAction={async () => {}} />,
  );
  const doubleTap = within(screen.getByTestId('double-tap-area'));
  expect(doubleTap.getByText('Say hello.')).toBeTruthy();
  expect(doubleTap.queryByRole('button', { name: accept })).toBeNull();
  expect(doubleTap.queryByRole('button', { name: skip })).toBeNull();
  // The swipe still covers the hints, so a swipe that starts on them skips.
  const swipe = within(screen.getByTestId('gesture-area'));
  expect(swipe.getByRole('button', { name: skip })).toBeTruthy();
});

it('stops both gestures while the place sheet is open, so a pill tap never starts a double tap', async () => {
  const props = {
    ...base,
    cards,
    turn: 0,
    onAction: async () => {},
  };
  const screen = await render(<OpenerStage {...props} />);
  expect([mockTap.enabled, mockPan.enabled]).toEqual([true, true]);
  await screen.rerender(<OpenerStage {...props} paused />);
  expect([mockTap.enabled, mockPan.enabled]).toEqual([false, false]);
  await screen.rerender(<OpenerStage {...props} />);
  expect([mockTap.enabled, mockPan.enabled]).toEqual([true, true]);
});

it('reports visual readiness once, after the opener has a size', async () => {
  const ready = jest.fn();
  const screen = await render(
    <OpenerStage
      {...base}
      cards={cards}
      turn={0}
      onAction={async () => {}}
      onVisualReady={ready}
    />,
  );
  const layout = async (width: number) =>
    await fireEvent(screen.getByTestId('opener'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width, height: width } },
    });
  await layout(0);
  expect(ready).not.toHaveBeenCalled();
  await layout(330);
  await layout(330);
  expect(ready).toHaveBeenCalledTimes(1);
});

it.each([false, true])(
  'skips on a swipe up and settles a short drag (reduced motion: %s)',
  async (reduced) => {
    mockReduceMotion = reduced;
    const onAction = jest.fn(async () => 1);
    const screen = await render(
      <OpenerStage {...base} cards={cards} turn={0} onAction={onAction} />,
    );
    const short = { translationY: -30, velocityY: -100 };
    await act(() => {
      mockPan.onUpdate!(short);
      mockPan.onDeactivate!({ ...short, canceled: false });
      mockPan.onFinalize!({ ...short, canceled: false });
    });
    expect(onAction).not.toHaveBeenCalled();
    // The settle back is a timing only when motion is on.
    expect(withTiming).toHaveBeenCalledTimes(reduced ? 0 : 2);
    jest.mocked(withTiming).mockClear();
    await act(async () =>
      mockPan.onDeactivate!({
        translationY: -90,
        velocityY: 0,
        canceled: false,
      }),
    );
    expect(onAction).toHaveBeenCalledWith(-1);
    await screen.rerender(
      <OpenerStage
        {...base}
        cards={cards.slice(1)}
        turn={1}
        onAction={onAction}
      />,
    );
    expect(screen.getByText('Ask a question.')).toBeTruthy();
    expect(screen.getByRole('button', { name: skip })).toBeEnabled();
    // Leave (lift and fade) then the next opener rises (grow, lift, fade).
    expect(withTiming).toHaveBeenCalledTimes(reduced ? 0 : 5);
  },
);

it('starts a released skip in the release frame, from the finger, at its speed', async () => {
  const onAction = jest.fn(async () => 1);
  await render(
    <OpenerStage {...base} cards={cards} turn={0} onAction={onAction} />,
  );
  const release = { translationY: -90, velocityY: -1000 };
  mockQueuedOnRN = [];
  mockPan.onUpdate!(release);
  jest.mocked(withTiming).mockClear();
  mockPan.onDeactivate!({ ...release, canceled: false });
  // Before JavaScript hears of the release, the opener is already leaving:
  // on up from where the finger let go and fading with the move, with no
  // settle or return first.
  const exit = releaseExit(release.translationY, release.velocityY);
  const calls = jest.mocked(withTiming).mock.calls;
  expect(calls.map(([to]) => to)).toEqual([exit.to, 0]);
  expect(exit.to).toBeLessThan(release.translationY);
  for (const [, config] of calls)
    expect(config).toMatchObject({ duration: exit.duration });
  expect(onAction).not.toHaveBeenCalled();
  const queued = mockQueuedOnRN;
  mockQueuedOnRN = null;
  await act(async () => queued.forEach((run) => run()));
  // The action does not start a second exit.
  expect(withTiming).toHaveBeenCalledTimes(2);
  expect(onAction).toHaveBeenCalledTimes(1);
  expect(onAction).toHaveBeenCalledWith(-1);
});

it('does not skip on a pull down or a canceled drag', async () => {
  const onAction = jest.fn(async () => 1);
  await render(
    <OpenerStage {...base} cards={cards} turn={0} onAction={onAction} />,
  );
  await act(async () => {
    mockPan.onDeactivate!({ translationY: 140, velocityY: 900 });
    mockPan.onDeactivate!({
      translationY: -140,
      velocityY: -900,
      canceled: true,
    });
  });
  expect(onAction).not.toHaveBeenCalled();
});

it('accepts on a double tap and ignores a failed one', async () => {
  const onAction = jest.fn(async () => 0);
  await render(
    <OpenerStage {...base} cards={cards} turn={0} onAction={onAction} />,
  );
  await act(async () =>
    mockTap.onDeactivate!({ translationY: 0, velocityY: 0, canceled: true }),
  );
  expect(onAction).not.toHaveBeenCalled();
  await act(async () =>
    mockTap.onDeactivate!({ translationY: 0, velocityY: 0, canceled: false }),
  );
  expect(onAction).toHaveBeenCalledWith(1);
});

it.each([false, true])(
  'ticks as a drag crosses the skip line and again when pulled back (reduced motion: %s)',
  async (reduced) => {
    mockReduceMotion = reduced;
    await render(
      <OpenerStage {...base} cards={cards} turn={0} onAction={async () => 0} />,
    );
    const drag = (translationY: number) =>
      mockPan.onUpdate!({ translationY, velocityY: 0 });
    await act(() => {
      drag(-40);
      drag(-71);
      drag(60);
    });
    expect(mockFeedback).not.toHaveBeenCalled();
    await act(() => {
      drag(-72);
      drag(-140);
    });
    expect(mockFeedback.mock.calls).toEqual([['selection']]);
    await act(() => drag(-50));
    expect(mockFeedback).toHaveBeenCalledTimes(2);
    await act(() => {
      drag(-90);
      mockPan.onFinalize!({ translationY: -90, velocityY: 0, canceled: true });
    });
    expect(mockFeedback).toHaveBeenCalledTimes(3);
    // A new drag starts under the line again.
    await act(() => drag(-90));
    expect(mockFeedback).toHaveBeenCalledTimes(4);
  },
);

it('reports each action before its exit, and nothing when refused', async () => {
  let finishExit!: (done: boolean) => void;
  jest.mocked(withTiming).mockImplementation((to, _config, callback) => {
    if (callback) finishExit = callback;
    return to;
  });
  const order: string[] = [];
  const onCommit = jest.fn((direction: -1 | 1) => {
    order.push(`commit ${direction}`);
  });
  const onAction = jest.fn(async (direction: -1 | 1) => {
    order.push(`action ${direction}`);
    return 0;
  });
  const props = { ...base, cards, turn: 0, onAction, onCommit };
  const screen = await render(<OpenerStage {...props} />);
  await act(async () =>
    mockTap.onDeactivate!({ translationY: 0, velocityY: 0, canceled: false }),
  );
  expect(order).toEqual(['commit 1']);
  await act(async () => finishExit(true));
  expect(order).toEqual(['commit 1', 'action 1']);
  await screen.unmount();
  jest.mocked(withTiming).mockImplementation((to, _config, callback) => {
    callback?.(true);
    return to;
  });
  const refused = await render(<OpenerStage {...props} disabled />);
  await act(async () =>
    mockTap.onDeactivate!({ translationY: 0, velocityY: 0, canceled: false }),
  );
  expect(onCommit).toHaveBeenCalledTimes(1);
  await refused.unmount();
});

it('gives screen readers both gestures as actions on the opener', async () => {
  mockReduceMotion = true;
  const onAction = jest.fn(async () => 0);
  const screen = await render(
    <OpenerStage {...base} cards={cards} turn={0} onAction={onAction} />,
  );
  const opener = screen.getByTestId('opener-text');
  expect(opener.props.accessibilityLabel).toBe('Say hello.');
  expect(opener.props.accessibilityActions).toEqual([
    { name: 'activate', label: accept },
    { name: 'skip', label: skip },
  ]);
  await act(async () =>
    opener.props.onAccessibilityAction({
      nativeEvent: { actionName: 'skip' },
    }),
  );
  expect(onAction).toHaveBeenLastCalledWith(-1);
  await act(async () =>
    opener.props.onAccessibilityAction({
      nativeEvent: { actionName: 'activate' },
    }),
  );
  expect(onAction).toHaveBeenLastCalledWith(1);
  expect(onAction).toHaveBeenCalledTimes(2);
});

it('animates an accept as a swell and a skip as a lift', async () => {
  const props = { ...base, cards, turn: 0, onAction: async () => 0 };
  const screen = await render(<OpenerStage {...props} />);
  await fireEvent.press(screen.getByRole('button', { name: accept }));
  expect(jest.mocked(withTiming).mock.calls[0]![0]).toBe(
    openerMotion.acceptGrow,
  );
  await act(async () => {});
  jest.mocked(withTiming).mockClear();
  await fireEvent.press(screen.getByRole('button', { name: skip }));
  expect(jest.mocked(withTiming).mock.calls[0]![0]).toBe(openerMotion.skipTo);
  for (const [, config] of jest.mocked(withTiming).mock.calls.slice(0, 2))
    expect(config).toMatchObject({ duration: openerMotion.leave });
});

it('finishes acceptance when a reduced-motion change cancels its in-flight exit', async () => {
  let finish!: (done: boolean) => void;
  jest.mocked(withTiming).mockImplementationOnce((to) => to);
  jest.mocked(withTiming).mockImplementationOnce((to, _config, callback) => {
    finish = callback!;
    return to;
  });
  jest.mocked(cancelAnimation).mockImplementation(() => finish(false));
  const onAction = jest.fn(async () => 0);
  const props = { ...base, cards, turn: 0, onAction };
  const screen = await render(<OpenerStage {...props} />);
  await fireEvent.press(screen.getByRole('button', { name: accept }));
  expect(onAction).not.toHaveBeenCalled();
  mockReduceMotion = true;
  await screen.rerender(<OpenerStage {...props} />);
  await act(async () => {});
  expect(onAction).toHaveBeenCalledTimes(1);
  expect(onAction).toHaveBeenCalledWith(1);
  expect(screen.getByRole('button', { name: accept })).toBeEnabled();
  await screen.unmount();
  jest.mocked(cancelAnimation).mockReset();
});

it.each([false, true])(
  'holds the accepted opener until the active view closes (reduced motion: %s)',
  async (reduced) => {
    mockReduceMotion = reduced;
    const onBusyChange = jest.fn();
    let confirm!: (turn: number) => void;
    const onAction = jest.fn(
      () =>
        new Promise<number>((resolve) => {
          confirm = resolve;
        }),
    );
    const props = { ...base, cards, onBusyChange, onAction };
    const screen = await render(<OpenerStage {...props} turn={0} />);
    await act(async () => {});
    await fireEvent.press(screen.getByRole('button', { name: accept }));
    // The parent opens the active view without advancing the queue.
    await screen.rerender(<OpenerStage {...props} turn={0} covered disabled />);
    await act(() => confirm(0));
    expect(onAction).toHaveBeenCalledWith(1);
    // Only the exit ran (grow and fade); nothing brought the opener back.
    expect(withTiming).toHaveBeenCalledTimes(reduced ? 0 : 2);
    expect(onBusyChange.mock.calls).toEqual([[true]]);
    expect(screen.getByRole('button', { name: accept })).toBeDisabled();
    await screen.rerender(
      <OpenerStage {...props} cards={cards.slice(1)} turn={1} />,
    );
    expect(screen.getByRole('button', { name: accept })).toBeEnabled();
    expect(onBusyChange.mock.calls).toEqual([[true], [false]]);
    expect(withTiming).toHaveBeenCalledTimes(reduced ? 0 : 2);
    await screen.unmount();
  },
);

it('brings the same opener back when the action does not advance the queue', async () => {
  const screen = await render(
    <OpenerStage {...base} cards={cards} turn={8} onAction={async () => 8} />,
  );
  await fireEvent.press(screen.getByRole('button', { name: skip }));
  await act(async () => {});
  expect(screen.getByText('Say hello.')).toBeTruthy();
  // The return keeps the lift it left with rather than rising from below.
  const returns = jest.mocked(withTiming).mock.calls.slice(2);
  expect(returns.map(([to]) => to)).toEqual([1, 0, 1]);
  expect(screen.getByRole('button', { name: skip })).toBeEnabled();
});

it('keeps input exclusive while one action is pending', async () => {
  mockReduceMotion = true;
  let finish!: () => void;
  const action = jest.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const screen = await render(
    <OpenerStage {...base} cards={cards} turn={0} onAction={action} />,
  );
  await fireEvent.press(screen.getByRole('button', { name: skip }));
  await fireEvent.press(screen.getByRole('button', { name: accept }));
  await act(async () =>
    mockTap.onDeactivate!({ translationY: 0, velocityY: 0 }),
  );
  expect(action).toHaveBeenCalledTimes(1);
  expect(action).toHaveBeenCalledWith(-1);
  expect(screen.getByRole('button', { name: accept })).toBeDisabled();
  expect(
    screen.getByRole('button', { name: 'Place: Cafe. Change place' }),
  ).toBeDisabled();
  // The swipe stays on so a swipe between openers is never lost. The double
  // tap turns off, so the Skip tap never counts toward an accept.
  expect(mockPan.enabled).toBe(true);
  expect(mockTap.enabled).toBe(false);
  await act(async () => finish());
  expect(screen.getByRole('button', { name: accept })).toBeEnabled();
  expect(mockPan.enabled).toBe(true);
  expect(action).toHaveBeenCalledTimes(1);
});

it.each([false, true])(
  'advances one opener for each of several fast swipes, with none dropped (reduced motion: %s)',
  async (reduced) => {
    mockReduceMotion = reduced;
    const deck = [
      { id: '1', text: 'Say hello.' },
      { id: '2', text: 'Ask a question.' },
      { id: '3', text: 'Give a compliment.' },
      { id: '4', text: 'Share a plan.' },
    ];
    let turn = 0;
    const onAction = jest.fn(async () => ++turn);
    const props = { ...base, onAction };
    const screen = await render(
      <OpenerStage {...props} cards={deck} turn={0} />,
    );
    const flick = { translationY: -40, velocityY: -1800, canceled: false };
    const swipe = () => {
      mockPan.onUpdate!(flick);
      mockPan.onDeactivate!(flick);
      mockPan.onFinalize!(flick);
    };
    // The first swipe skips, and the second lands while the first opener is
    // still leaving, before the next one is on the page.
    await act(async () => {
      swipe();
      swipe();
    });
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(mockPan.enabled).toBe(true);
    // The next opener arrives and the waiting swipe skips it at once.
    await screen.rerender(
      <OpenerStage {...props} cards={deck.slice(1)} turn={1} />,
    );
    await act(async () => {});
    expect(onAction).toHaveBeenCalledTimes(2);
    await screen.rerender(
      <OpenerStage {...props} cards={deck.slice(2)} turn={2} />,
    );
    // The moment the third opener is on the page it takes a swipe, without
    // waiting for its rise to finish.
    expect(screen.getByText('Give a compliment.')).toBeTruthy();
    await act(async () => swipe());
    expect(onAction).toHaveBeenCalledTimes(3);
    expect(onAction.mock.calls).toEqual([[-1], [-1], [-1]]);
    await screen.rerender(
      <OpenerStage {...props} cards={deck.slice(3)} turn={3} />,
    );
    await act(async () => {});
    // Nothing more was waiting.
    expect(onAction).toHaveBeenCalledTimes(3);
    expect(screen.getByRole('button', { name: skip })).toBeEnabled();
  },
);

it('lets a drag take the next opener mid-rise, from where it is', async () => {
  let turn = 0;
  const onAction = jest.fn(async () => ++turn);
  const props = { ...base, onAction };
  const screen = await render(
    <OpenerStage {...props} cards={cards} turn={0} />,
  );
  const first = { translationY: -90, velocityY: -1000, canceled: false };
  await act(async () => {
    mockPan.onUpdate!(first);
    mockPan.onDeactivate!(first);
    mockPan.onFinalize!(first);
  });
  // The next opener's rise (grow, lift, fade) never finishes: it holds 30
  // below its place, half faded in.
  jest
    .mocked(withTiming)
    .mockImplementationOnce(() => 1)
    .mockImplementationOnce(() => 30)
    .mockImplementationOnce(() => 0.5);
  await screen.rerender(
    <OpenerStage {...props} cards={cards.slice(1)} turn={1} />,
  );
  expect(screen.getByRole('button', { name: skip })).toBeEnabled();
  jest.mocked(withTiming).mockClear();
  const second = { translationY: -150, velocityY: -1200, canceled: false };
  await act(async () => {
    mockPan.onUpdate!(second);
    mockPan.onDeactivate!(second);
    mockPan.onFinalize!(second);
  });
  expect(onAction).toHaveBeenCalledTimes(2);
  // It left from 30 - 150, where the finger had carried it, not from -150.
  const exit = releaseExit(30 - 150, second.velocityY);
  expect(jest.mocked(withTiming).mock.calls[0]![0]).toBe(exit.to);
  expect(exit.to).not.toBe(releaseExit(-150, second.velocityY).to);
});

it('skips with a swipe that began while the last opener was leaving', async () => {
  let turn = 0;
  const onAction = jest.fn(async () => ++turn);
  const props = { ...base, onAction };
  let finishExit!: (done: boolean) => void;
  jest.mocked(withTiming).mockImplementationOnce((to) => to);
  jest.mocked(withTiming).mockImplementationOnce((to, _config, finish) => {
    finishExit = finish!;
    return to;
  });
  const screen = await render(
    <OpenerStage {...props} cards={cards} turn={0} />,
  );
  const first = { translationY: -90, velocityY: -1000, canceled: false };
  await act(async () => {
    mockPan.onUpdate!(first);
    mockPan.onDeactivate!(first);
    mockPan.onFinalize!(first);
  });
  // The finger goes down and starts up while the opener is still leaving.
  await act(async () =>
    mockPan.onUpdate!({ translationY: -30, velocityY: -1400 }),
  );
  await act(async () => finishExit(true));
  await screen.rerender(
    <OpenerStage {...props} cards={cards.slice(1)} turn={1} />,
  );
  // It lets go a few points later, over the next opener.
  const release = { translationY: -38, velocityY: -1400, canceled: false };
  await act(async () => {
    mockPan.onUpdate!(release);
    mockPan.onDeactivate!(release);
    mockPan.onFinalize!(release);
  });
  expect(onAction).toHaveBeenCalledTimes(2);
  expect(onAction.mock.calls).toEqual([[-1], [-1]]);
});

it('does not send an action when the page unmounts before the exit finishes', async () => {
  let finishExit!: (finished: boolean) => void;
  jest.mocked(withTiming).mockImplementationOnce((to) => to);
  jest.mocked(withTiming).mockImplementationOnce((to, _config, finish) => {
    finishExit = finish!;
    return to;
  });
  const action = jest.fn(async () => {});
  const screen = await render(
    <OpenerStage {...base} cards={cards} turn={0} onAction={action} />,
  );
  await fireEvent.press(screen.getByRole('button', { name: accept }));
  expect(action).not.toHaveBeenCalled();
  await screen.unmount();
  await act(() => finishExit(true));
  expect(action).not.toHaveBeenCalled();
});

it('draws nothing to act on for an empty queue', async () => {
  const action = jest.fn(async () => {});
  const screen = await render(
    <OpenerStage {...base} cards={[]} turn={0} onAction={action} />,
  );
  expect(screen.queryByTestId('opener')).toBeNull();
  expect(screen.getByRole('button', { name: accept })).toBeDisabled();
  expect(mockPan.enabled).toBe(false);
  expect(mockTap.enabled).toBe(false);
});

it.each(['light', 'dark'] as const)(
  'paints the %s opener from its theme roles at the board sizes',
  async (appearance) => {
    const theme = themes[appearance].colors;
    const screen = await render(
      <AppearanceContext.Provider
        value={{
          ...themes[appearance],
          loading: false,
          saving: false,
          error: null,
          setAppearance: async () => {},
        }}
      >
        <OpenerStage
          {...base}
          cards={cards}
          turn={0}
          onAction={async () => {}}
        />
      </AppearanceContext.Provider>,
    );
    const style = (node: { props: { style?: unknown } }) =>
      StyleSheet.flatten(node.props.style as never);
    // ScaledText applies the window's font scale up to each cap.
    const scaled = (size: number, cap: number) =>
      size * Math.min(Dimensions.get('window').fontScale, cap);
    expect(style(screen.getByTestId('opener-place'))).toMatchObject({
      borderColor: theme.openers.pillBorder,
      borderWidth: 1.5,
      minHeight: 36,
    });
    // Anthony asked for every text and icon on the Openers page in white in
    // navy only. Cream keeps the board's navy ink.
    const foreground = { light: '#102C49', dark: '#FFFFFF' }[appearance];
    expect(theme.openers.foreground).toBe(foreground);
    expect(style(screen.getByText('Cafe'))).toMatchObject({
      color: foreground,
      fontSize: scaled(14, 1.3),
    });
    // W1S1LF and W1S1LFC set the opener in the 29pt display serif.
    expect(style(screen.getByTestId('opener-text'))).toMatchObject({
      color: foreground,
      fontSize: scaled(29, 1.4),
      textAlign: 'center',
    });
    expect(style(screen.getByText(accept))).toMatchObject({
      color: foreground,
      fontSize: scaled(15, 1.3),
    });
    expect(style(screen.getByText(skip))).toMatchObject({ color: foreground });
    // Every icon stroke: the pill's place icon and chevron, and both gesture
    // icons.
    const strokes = screen.container
      .queryAll((node) => typeof node.props.stroke === 'string')
      .map((node) => node.props.stroke as string);
    expect(strokes.length).toBeGreaterThanOrEqual(4);
    expect(new Set(strokes)).toEqual(new Set([foreground]));
    const fills = screen.container
      .queryAll(
        (node) =>
          typeof node.props.fill === 'string' && node.props.fill !== 'none',
      )
      .map((node) => node.props.fill as string);
    expect(fills.every((fill) => fill === foreground)).toBe(true);
  },
);

it.each([
  [-72, 0, true],
  [-71, 0, false],
  [-20, -700, true],
  [-16, -900, false],
  [-30, -699, false],
  [80, -900, false],
])('treats a drag of %s at %s pt/s as a skip: %s', (y, velocity, skips) => {
  expect(swipedUp(y, velocity)).toBe(skips);
});

it.each([
  [-90, -1000, -160, 140],
  [-90, 0, -160, openerMotion.leave],
  [-72, -300, -142, openerMotion.leave],
  [-200, -500, -270, openerMotion.leave],
  [-80, -5000, -150, openerMotion.flickLeave],
])(
  'continues a release at %s, %s pt/s up to %s over %s ms',
  (y, velocity, to, duration) => {
    expect(releaseExit(y, velocity)).toEqual({ to, duration });
  },
);

it('starts a released exit at the finger speed when the timing allows', () => {
  const { to, duration } = releaseExit(-90, -1000);
  expect(((releaseSlope * (-90 - to)) / duration) * 1000).toBeCloseTo(1000);
});
