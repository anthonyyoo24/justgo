import {
  act,
  fireEvent,
  render,
  waitFor,
  within,
} from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { cancelAnimation, withTiming } from 'react-native-reanimated';
import { ChallengeDeck } from './ChallengeDeck';
import { themes } from '../../../theme/palettes';
import { AppearanceContext } from '../../../platform/appearance/appearance';
import { stopPaint } from '../../../theme/stop-paint';
type PanEvent = {
  translationX: number;
  translationY: number;
  velocityX: number;
};
let mockPanCallbacks: Record<
  string,
  (event: PanEvent, success?: boolean) => void
> = {};
jest.mock('react-native-gesture-handler', () => {
  const chain = () => {
    const g: Record<string, unknown> = {};
    for (const name of [
      'enabled',
      'activeOffsetX',
      'failOffsetY',
      'onUpdate',
      'onEnd',
      'onFinalize',
    ])
      g[name] = (value: unknown) => {
        if (name.startsWith('on'))
          mockPanCallbacks[name] = value as (typeof mockPanCallbacks)[string];
        return g;
      };
    return g;
  };
  return {
    Gesture: { Pan: chain },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  };
});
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
    Easing: { out: () => 0, cubic: 0, bezier: () => 0 },
    withTiming: jest.fn(
      (to: unknown, _config: unknown, callback?: (done: boolean) => void) => {
        callback?.(true);
        return to;
      },
    ),
  };
});
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (
    callback: (...mockArgs: unknown[]) => void,
    ...args: unknown[]
  ) => callback(...args),
}));
let mockReduceMotion = false;
jest.mock('../../../platform/motion/motion', () => ({
  useReduceMotion: () => mockReduceMotion,
}));
const mockFeedback = jest.fn();
jest.mock('../../../platform/haptics/haptics', () => ({
  useHapticFeedback: () => mockFeedback,
}));
beforeEach(() => {
  mockReduceMotion = false;
  mockPanCallbacks = {};
  mockFeedback.mockClear();
});
const cards = [
  { id: '1', text: 'Say hello.' },
  { id: '2', text: 'Ask a question.' },
  { id: '3', text: 'Give a compliment.' },
  { id: '4', text: 'Ask for a recommendation.' },
];

it('waits for the front card’s layout before reporting visual readiness', async () => {
  const ready = jest.fn();
  const screen = await render(
    <ChallengeDeck
      cards={cards}
      venue="cafe"
      label="Cafe"
      turn={0}
      onAction={async () => {}}
      onVisualReady={ready}
    />,
  );
  expect(ready).not.toHaveBeenCalled();
  const layout = async () =>
    await fireEvent(screen.getByTestId('challenge-card'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 220, height: 273 } },
    });
  await layout();
  expect(ready).toHaveBeenCalledTimes(1);
  await layout();
  await screen.rerender(
    <ChallengeDeck
      cards={cards.slice(1)}
      venue="cafe"
      label="Cafe"
      turn={1}
      onAction={async () => {}}
      onVisualReady={ready}
    />,
  );
  expect(ready).toHaveBeenCalledTimes(1);
});

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../test-support/svg'),
);

it('ignores queued-card layout and reports readiness after a nonempty front layout', async () => {
  const ready = jest.fn();
  const screen = await render(
    <ChallengeDeck
      cards={cards}
      venue="cafe"
      label="Cafe"
      turn={0}
      onAction={async () => {}}
      onVisualReady={ready}
    />,
  );
  const layout = async (
    node: ReturnType<typeof screen.getByTestId>,
    width: number,
  ) =>
    await fireEvent(node, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width, height: 273 } },
    });
  await layout(
    screen.getByTestId('challenge-back-2', { includeHiddenElements: true }),
    220,
  );
  expect(ready).not.toHaveBeenCalled();
  const front = screen.getByTestId('challenge-card');
  await layout(front, 0);
  expect(ready).not.toHaveBeenCalled();
  await layout(front, 220);
  expect(ready).toHaveBeenCalledTimes(1);
});

it.each([false, true])(
  'preserves swipes and removes automatic travel when motion is reduced: %s',
  async (reduced) => {
    mockReduceMotion = reduced;
    jest.mocked(withTiming).mockClear();
    const onAction = jest.fn(async () => 1);
    const props = { venue: 'cafe' as const, label: 'Cafe', onAction };
    const screen = await render(
      <ChallengeDeck {...props} cards={cards} turn={0} />,
    );
    const short = { translationX: 20, translationY: 10, velocityX: 0 };
    await act(() => {
      mockPanCallbacks.onUpdate!(short);
      mockPanCallbacks.onEnd!(short);
      mockPanCallbacks.onFinalize!(short, false);
    });
    expect(withTiming).toHaveBeenCalledTimes(reduced ? 0 : 2);
    expect(onAction).not.toHaveBeenCalled();
    jest.mocked(withTiming).mockClear();
    await act(async () =>
      mockPanCallbacks.onEnd!({
        translationX: -100,
        translationY: 0,
        velocityX: 0,
      }),
    );
    expect(onAction).toHaveBeenCalledWith(-1);
    await screen.rerender(
      <ChallengeDeck {...props} cards={cards.slice(1)} turn={1} />,
    );
    expect(
      screen.getByRole('button', { name: 'Skip challenge' }),
    ).toBeEnabled();
    expect(withTiming).toHaveBeenCalledTimes(reduced ? 0 : 1);
  },
);

it('finishes acceptance when a reduced-motion change cancels its in-flight exit', async () => {
  let finish!: (done: boolean) => void;
  jest.mocked(withTiming).mockImplementationOnce((to, _config, callback) => {
    finish = callback!;
    return to;
  });
  jest.mocked(cancelAnimation).mockImplementation(() => finish(false));
  const onAction = jest.fn(async () => 0);
  const props = {
    cards,
    venue: 'cafe' as const,
    label: 'Cafe',
    turn: 0,
    onAction,
  };
  const screen = await render(<ChallengeDeck {...props} />);
  await fireEvent.press(
    screen.getByRole('button', { name: "I'll do it, accept challenge" }),
  );
  expect(onAction).not.toHaveBeenCalled();
  mockReduceMotion = true;
  await screen.rerender(<ChallengeDeck {...props} />);
  await act(async () => {});
  expect(onAction).toHaveBeenCalledTimes(1);
  expect(onAction).toHaveBeenCalledWith(1);
  expect(
    screen.getByRole('button', { name: "I'll do it, accept challenge" }),
  ).toBeEnabled();
  await screen.unmount();
  jest.mocked(cancelAnimation).mockReset();
});
it.each([false, true])(
  'holds the accepted deck until the active surface closes (reduced motion: %s)',
  async (reduced) => {
    mockReduceMotion = reduced;
    jest.mocked(withTiming).mockClear();
    const onBusyChange = jest.fn();
    let confirm!: (turn: number) => void;
    const onAction = jest.fn(
      () =>
        new Promise<number>((resolve) => {
          confirm = resolve;
        }),
    );
    const props = {
      cards,
      venue: 'cafe' as const,
      label: 'Cafe',
      onBusyChange,
      onAction,
    };
    const screen = await render(<ChallengeDeck {...props} turn={0} />);
    await act(async () => {});
    await fireEvent.press(
      screen.getByRole('button', { name: "I'll do it, accept challenge" }),
    );
    // The parent opens the modal without advancing the browsing queue.
    await screen.rerender(
      <ChallengeDeck {...props} turn={0} covered disabled />,
    );
    await act(() => confirm(0));
    expect(onAction).toHaveBeenCalledWith(1);
    expect(withTiming).toHaveBeenCalledTimes(reduced ? 0 : 1);
    expect(onBusyChange.mock.calls).toEqual([[true]]);
    expect(
      screen.getByRole('button', { name: "I'll do it, accept challenge" }),
    ).toBeDisabled();
    // Give up advances the queue and uncovers the existing deck; input works
    // again without a return animation of the accepted card.
    await screen.rerender(
      <ChallengeDeck {...props} cards={cards.slice(1)} turn={1} />,
    );
    expect(
      screen.getByRole('button', { name: "I'll do it, accept challenge" }),
    ).toBeEnabled();
    expect(onBusyChange.mock.calls).toEqual([[true], [false]]);
    expect(withTiming).toHaveBeenCalledTimes(reduced ? 0 : 1);
    await screen.unmount();
  },
);
it('restores an unconfirmed action so the same card can be tried again', async () => {
  mockReduceMotion = false;
  jest.mocked(withTiming).mockClear();
  const action = jest.fn(async () => 0);
  const screen = await render(
    <ChallengeDeck
      cards={cards}
      venue="cafe"
      label="Cafe"
      turn={0}
      onAction={action}
    />,
  );
  await act(async () => {});
  await fireEvent.press(screen.getByRole('button', { name: 'Skip challenge' }));
  await act(async () => {});
  expect(withTiming).toHaveBeenCalledTimes(2);
  expect(jest.mocked(withTiming).mock.calls[1]![0]).toMatchObject({
    x: 0,
    progress: 0,
  });
  expect(
    screen.getByRole('button', { name: "I'll do it, accept challenge" }),
  ).toBeEnabled();
  await screen.unmount();
});
it.each(['light', 'dark'] as const)(
  'draws every %s deck layer in the one card color',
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
        <ChallengeDeck
          cards={cards}
          venue="cafe"
          label="Cafe"
          turn={0}
          onAction={async () => {}}
        />
      </AppearanceContext.Provider>,
    );
    await act(async () => {});
    const layers = [
      screen.getByTestId('challenge-card'),
      ...['2', '3', '4'].map((id) =>
        screen.getByTestId(`challenge-back-${id}`, {
          includeHiddenElements: true,
        }),
      ),
    ];
    for (const layer of layers)
      expect(StyleSheet.flatten(layer.props.style)).toMatchObject({
        backgroundColor: theme.card,
        borderColor: theme.cardBorder,
      });
    // Boards A6 (cream) and A5 (navy) give the front card and the cards
    // behind it their own shadows.
    const shadows = {
      light: [
        '0px 16px 34px rgba(110, 70, 40, 0.16)',
        '-3px 5px 12px rgba(110, 70, 40, 0.12)',
      ],
      dark: [
        '0px 18px 40px rgba(5, 18, 30, 0.35)',
        '-4px 6px 14px rgba(5, 18, 30, 0.28)',
      ],
    }[appearance];
    expect(
      layers.map((layer) => StyleSheet.flatten(layer.props.style).boxShadow),
    ).toEqual([shadows[0], shadows[1], shadows[1], shadows[1]]);
    expect(
      StyleSheet.flatten(screen.getByText(cards[0]!.text).props.style).color,
    ).toBe(theme.cardText);
    expect(
      StyleSheet.flatten(
        within(screen.getByTestId('challenge-face-1')).getByTestId(
          'challenge-copy-panel',
        ).props.style,
      ).backgroundColor,
    ).toBe(theme.iconChip);
    // Board A6 fills the accept pill navy with cream text; A5 inverts it.
    expect([theme.primary, theme.onPrimary]).toEqual(
      appearance === 'light' ? ['#142F46', '#F9EFE8'] : ['#FCE1CB', '#102C49'],
    );
    expect(screen.getByText("I'll do it")).toHaveStyle({
      color: theme.onPrimary,
    });
    expect(
      screen.getByRole('button', { name: "I'll do it, accept challenge" }),
    ).toHaveStyle({ backgroundColor: theme.primary });
    expect(screen.getByText('Skip')).toHaveStyle({ color: theme.text });
    // Boards A5 and A6: a pale Skip face in cream, an outline only in navy.
    expect(screen.getByRole('button', { name: 'Skip challenge' })).toHaveStyle({
      backgroundColor: theme.secondary,
      borderColor: theme.secondaryBorder,
    });
    expect(
      StyleSheet.flatten(
        within(screen.getByTestId('challenge-card')).getByText('CAFE').props
          .style,
      ).color,
    ).toBe(theme.cardLabel);
    // Board A5 lights the navy deck from behind; A6 draws no light.
    const glow = screen.getByTestId('challenge-deck-glow', {
      includeHiddenElements: true,
    });
    const gradient = screen.container.queryAll(
      (node) => node.type === 'RadialGradient',
    );
    expect(gradient).toHaveLength(1);
    expect(
      screen.container
        .queryAll((node) => node.type === 'Stop')
        .map((stop) => ({
          stopColor: stop.props.stopColor,
          stopOpacity: stop.props.stopOpacity,
        })),
    ).toEqual([stopPaint(theme.deckGlow), stopPaint(theme.deckGlow, 0)]);
    expect(
      screen.container.queryAll(
        (node) =>
          node.type === 'Rect' &&
          node.props.fill === `url(#${gradient[0]!.props.id})`,
      ),
    ).toHaveLength(1);
    expect(glow.props.pointerEvents).toBe('none');
  },
);

it('keeps button input exclusive while the same confirmed action is pending', async () => {
  mockReduceMotion = true;
  let finish!: () => void;
  const action = jest.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const screen = await render(
    <ChallengeDeck
      cards={cards}
      venue="cafe"
      label="Cafe"
      turn={0}
      onAction={action}
    />,
  );
  await act(async () => {});
  await fireEvent.press(screen.getByRole('button', { name: 'Skip challenge' }));
  await fireEvent.press(
    screen.getByRole('button', { name: "I'll do it, accept challenge" }),
  );
  await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
  expect(action).toHaveBeenCalledWith(-1);
  expect(
    screen.getByRole('button', { name: "I'll do it, accept challenge" }).props
      .accessibilityState.disabled,
  ).toBe(true);
  // Saving still blocks duplicate input, but does not flash both controls pale.
  await screen.rerender(
    <ChallengeDeck
      cards={cards}
      venue="cafe"
      label="Cafe"
      turn={0}
      disabled
      onAction={action}
    />,
  );
  for (const name of ['Skip challenge', "I'll do it, accept challenge"]) {
    expect(
      StyleSheet.flatten(screen.getByRole('button', { name }).props.style)
        .opacity ?? 1,
    ).toBe(1);
  }
  await screen.rerender(
    <ChallengeDeck
      cards={cards}
      venue="cafe"
      label="Cafe"
      turn={0}
      onAction={action}
    />,
  );
  await act(async () => finish());
  expect(
    screen.getByRole('button', { name: "I'll do it, accept challenge" }).props
      .accessibilityState.disabled,
  ).toBe(false);
  expect(screen.getByLabelText('Cafe. Say hello.. Five minutes.')).toBeTruthy();
});
it('keeps action buttons fully opaque during a background refresh', async () => {
  const screen = await render(
    <ChallengeDeck
      cards={cards}
      venue="cafe"
      label="Cafe"
      turn={0}
      disabled
      onAction={async () => {}}
    />,
  );
  await act(async () => {});
  for (const name of ['Skip challenge', "I'll do it, accept challenge"]) {
    const button = screen.getByRole('button', { name });
    expect(button.props.accessibilityState.disabled).toBe(true);
    expect(StyleSheet.flatten(button.props.style).opacity ?? 1).toBe(1);
  }
});
it('hides queued content from screen readers and renders no duplicate cards for a one-card queue', async () => {
  const screen = await render(
    <ChallengeDeck
      cards={[cards[0]!]}
      venue="cafe"
      label="Cafe"
      turn={0}
      onAction={async () => {}}
    />,
  );
  await act(async () => {});
  expect(screen.getAllByText('Say hello.')).toHaveLength(1);
  await screen.rerender(
    <ChallengeDeck
      cards={cards}
      venue="cafe"
      label="Cafe"
      turn={0}
      onAction={async () => {}}
    />,
  );
  expect(screen.queryByText('Ask a question.')).toBeNull();
});
it('does not send an acceptance when navigation interrupts before the animation hands off', async () => {
  mockReduceMotion = false;
  let finishExit!: (finished: boolean) => void;
  jest.mocked(withTiming).mockImplementationOnce((to, _config, finish) => {
    finishExit = finish!;
    return to;
  });
  const action = jest.fn(async () => {});
  const screen = await render(
    <ChallengeDeck
      cards={cards}
      venue="cafe"
      label="Cafe"
      turn={0}
      onAction={action}
    />,
  );
  await act(async () => {});
  await fireEvent.press(
    screen.getByRole('button', { name: "I'll do it, accept challenge" }),
  );
  expect(action).not.toHaveBeenCalled();
  expect(finishExit).toEqual(expect.any(Function));
  await screen.unmount();
  await act(() => finishExit(true));
  expect(action).not.toHaveBeenCalled();
});

it('keeps the frame and action area stable when short and long challenges advance', async () => {
  const long = {
    id: 'long',
    text: 'Ask someone nearby for a recommendation for a place they enjoy visiting in the neighborhood.',
  };
  const props = {
    venue: 'cafe' as const,
    label: 'Cafe',
    onAction: async () => {},
  };
  const screen = await render(
    <ChallengeDeck {...props} cards={[cards[0]!, long]} turn={0} />,
  );
  await act(async () => {});
  const frame = StyleSheet.flatten(
    screen.getByTestId('challenge-card').props.style,
  );
  const stage = StyleSheet.flatten(
    screen.getByTestId('challenge-stage').props.style,
  );
  const scale = frame.width / (268 / 1.2);
  // Boards A5 and A6 draw a 268 x 324 card 16px inside a 356px stage and
  // set the buttons 70px below it, at the 1.2 scale of a 390px screen.
  expect(scale).toBe(1.2);
  expect(frame.width).toBeCloseTo(268);
  expect(frame.height).toBeCloseTo(324);
  expect(frame.borderRadius).toBeCloseTo(26);
  const chip = screen.getAllByTestId(/^challenge-icon-/, {
    includeHiddenElements: true,
  })[0]!;
  // The venue chip is 58pt with a 28pt icon on the boards.
  expect(StyleSheet.flatten(chip.props.style).width).toBeCloseTo(58);
  expect(
    chip.queryAll((node) => node.type === 'Svg')[0]!.props.width,
  ).toBeCloseTo(28);
  expect(stage.height).toBeCloseTo(356);
  expect((stage.height - frame.height) / 2 + stage.marginBottom).toBeCloseTo(
    70,
  );
  // Padding on a button would count toward its flex basis and push the row
  // off the boards' 142 : 196 split, so the labels carry the inset.
  const button = (name: string) =>
    StyleSheet.flatten(screen.getByRole('button', { name }).props.style);
  expect(button('Skip challenge')).toMatchObject({ flex: 1 });
  expect(button("I'll do it, accept challenge")).toMatchObject({ flex: 1.4 });
  for (const name of ['Skip challenge', "I'll do it, accept challenge"])
    expect(button(name).paddingHorizontal).toBeUndefined();
  expect(
    StyleSheet.flatten(screen.getByText('Skip').props.style).paddingHorizontal,
  ).toBe(12);
  expect(
    StyleSheet.flatten(screen.getByTestId('challenge-action-space').props.style)
      .justifyContent,
  ).toBe('flex-start');
  expect(
    StyleSheet.flatten(screen.getByText(cards[0]!.text).props.style).fontSize,
  ).toBe(17.5 * scale);
  await screen.rerender(
    <ChallengeDeck {...props} cards={[long, cards[0]!]} turn={1} />,
  );
  expect(
    StyleSheet.flatten(screen.getByTestId('challenge-card').props.style),
  ).toMatchObject({
    width: frame.width,
    height: frame.height,
  });

  expect(
    StyleSheet.flatten(screen.getByTestId('challenge-stage').props.style),
  ).toEqual(stage);
  expect(screen.getByText(long.text).props.numberOfLines).toBeUndefined();
  expect(
    StyleSheet.flatten(screen.getByText(long.text).props.style).fontSize,
  ).toBe(17.5 * scale);
  expect(screen.getByTestId('challenge-copy-scroll-long')).toBeTruthy();
});

// The longest catalog prompts wrap to five lines in Baskerville at the card's
// width (measured in the web drive), so the face must hold five without scrolling.
it('leaves room for five lines of the longest catalog prompt', async () => {
  const card = {
    id: 'longest',
    text: 'Make a friendly comment about the song to someone beside you on the dance floor.',
  };
  const screen = await render(
    <ChallengeDeck
      cards={[card]}
      venue="bars"
      label="Bars"
      turn={0}
      onAction={async () => {}}
    />,
  );
  await act(async () => {});
  const flat = (id: string) =>
    StyleSheet.flatten(
      screen.getByTestId(id, { includeHiddenElements: true }).props.style,
    );
  const frame = flat('challenge-card');
  const face = flat('challenge-face-longest');
  const icon = flat('challenge-icon-longest');
  const panel = flat('challenge-copy-panel');
  const label = StyleSheet.flatten(screen.getByText('BARS').props.style);
  const copy = StyleSheet.flatten(screen.getByText(card.text).props.style);
  const scale = frame.width / (268 / 1.2);
  const available =
    frame.height -
    2 * Number(frame.borderWidth) -
    Number(face.paddingTop) -
    Number(face.paddingBottom) -
    2 * Number(face.gap) -
    Number(label.lineHeight) -
    Number(icon.height) -
    2 * Number(panel.paddingVertical);
  expect(screen.getByText(card.text).props.numberOfLines).toBeUndefined();
  expect(copy.fontSize).toBe(17.5 * scale);
  expect(available).toBeGreaterThanOrEqual(5 * Number(copy.lineHeight));
});

it('keeps the face coordinate system when a queued card becomes the front card', async () => {
  const props = {
    venue: 'cafe' as const,
    label: 'Cafe',
    onAction: async () => {},
  };
  const screen = await render(
    <ChallengeDeck {...props} cards={cards} turn={0} />,
  );
  await act(async () => {});
  const queued = screen.getByTestId('challenge-face-2', {
    includeHiddenElements: true,
  });
  const queuedFace = StyleSheet.flatten(queued.props.style);
  const back = StyleSheet.flatten(
    screen.getByTestId('challenge-back-2', { includeHiddenElements: true })
      .props.style,
  );
  // The reveal layer fills the frame; it cannot add another padding origin.
  expect(
    screen.getByTestId('challenge-reveal-2', { includeHiddenElements: true })
      .props.style,
  ).toContainEqual(StyleSheet.absoluteFill);
  expect(queuedFace).toMatchObject({
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  });
  await screen.rerender(
    <ChallengeDeck {...props} cards={cards.slice(1)} turn={1} />,
  );
  // Keep the native face mounted through promotion.
  expect(screen.getByTestId('challenge-face-2')).toBe(queued);
  expect(
    StyleSheet.flatten(screen.getByTestId('challenge-face-2').props.style),
  ).toEqual(queuedFace);
  expect(
    StyleSheet.flatten(screen.getByTestId('challenge-card').props.style),
  ).toMatchObject({ width: back.width, height: back.height });
});

it('fans the back cards from their bottom center and tilts the front card from its center', async () => {
  const screen = await render(
    <ChallengeDeck
      venue="cafe"
      label="Cafe"
      cards={cards}
      turn={0}
      onAction={async () => {}}
    />,
  );
  expect(
    StyleSheet.flatten(screen.getByTestId('challenge-card').props.style),
  ).toMatchObject({ transformOrigin: 'center' });
  expect(
    StyleSheet.flatten(
      screen.getByTestId('challenge-back-2', { includeHiddenElements: true })
        .props.style,
    ),
  ).toMatchObject({ transformOrigin: 'center bottom' });
});

it('holds the promoted stack and locks input until the acknowledged queue is rendered', async () => {
  mockReduceMotion = true;
  const action = jest.fn(async () => 1);
  const props = { venue: 'cafe' as const, label: 'Cafe', onAction: action };
  const screen = await render(
    <ChallengeDeck {...props} cards={cards} turn={0} />,
  );
  await act(async () => {});
  const queued = screen.getByTestId('challenge-face-2', {
    includeHiddenElements: true,
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Skip challenge' }));
  await act(async () => {});
  // A resolved save is not proof that React has committed its new queue yet.
  expect(screen.getByRole('button', { name: 'Skip challenge' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Skip challenge' }));
  expect(action).toHaveBeenCalledTimes(1);
  await screen.rerender(
    <ChallengeDeck {...props} cards={cards.slice(1)} turn={1} />,
  );
  expect(screen.getByTestId('challenge-face-2')).toBe(queued);
  expect(
    screen.getByRole('button', { name: 'Skip challenge' }),
  ).not.toBeDisabled();
});

it('restores the original card when a save does not advance the queue', async () => {
  mockReduceMotion = false;
  const screen = await render(
    <ChallengeDeck
      cards={cards}
      venue="cafe"
      label="Cafe"
      turn={8}
      onAction={async () => 8}
    />,
  );
  await act(async () => {});
  const original = screen.getByTestId('challenge-face-1');
  await fireEvent.press(screen.getByRole('button', { name: 'Skip challenge' }));
  await act(async () => {});
  expect(screen.getByTestId('challenge-face-1')).toBe(original);
  expect(
    screen.getByRole('button', { name: 'Skip challenge' }),
  ).not.toBeDisabled();
});

it.each(['streets', 'park', 'gym', 'cafe', 'bookstore', 'bars'] as const)(
  'keeps the %s card color and venue icon through promotion',
  async (venue) => {
    const props = { venue, label: venue, onAction: async () => {} };
    const screen = await render(
      <ChallengeDeck {...props} cards={cards} turn={0} />,
    );
    await act(async () => {});
    const icon = (id: string) =>
      screen
        .getByTestId(`challenge-icon-${id}`, { includeHiddenElements: true })
        .queryAll((node) => node.type === 'Path')
        .map((path) => path.props.d as string);
    const drawn = icon('1');
    expect(drawn).toHaveLength(1);
    for (const index of [1, 2, 3]) {
      const id = cards[index]!.id;
      expect(icon(id)).toEqual(drawn);
      await screen.rerender(
        <ChallengeDeck {...props} cards={cards.slice(index)} turn={index} />,
      );
      expect(icon(id)).toEqual(drawn);
      expect(
        StyleSheet.flatten(screen.getByTestId('challenge-card').props.style)
          .backgroundColor,
      ).toBe(themes.dark.colors.card);
    }
  },
);

it.each([false, true])(
  'ticks as a drag crosses the commit line and again when pulled back (reduced motion: %s)',
  async (reduced) => {
    mockReduceMotion = reduced;
    const screen = await render(
      <ChallengeDeck
        cards={cards}
        venue="cafe"
        label="Cafe"
        turn={0}
        onAction={async () => {}}
      />,
    );
    const drag = (translationX: number) =>
      mockPanCallbacks.onUpdate!({
        translationX,
        translationY: 0,
        velocityX: 0,
      });
    await act(() => {
      drag(40);
      drag(79);
    });
    expect(mockFeedback).not.toHaveBeenCalled();
    await act(() => {
      drag(80);
      drag(140);
    });
    expect(mockFeedback.mock.calls).toEqual([['selection']]);
    await act(() => drag(60));
    expect(mockFeedback).toHaveBeenCalledTimes(2);
    // Crossing straight to the other side is one tick per line.
    await act(() => {
      drag(-90);
      mockPanCallbacks.onFinalize!(
        { translationX: -90, translationY: 0, velocityX: 0 },
        false,
      );
    });
    expect(mockFeedback).toHaveBeenCalledTimes(3);
    // A new drag starts inside the line again.
    await act(() => drag(-90));
    expect(mockFeedback).toHaveBeenCalledTimes(4);
    await screen.unmount();
  },
);

it('reports a commit before the exit animation and stays silent when refused', async () => {
  let finishExit!: (done: boolean) => void;
  jest.mocked(withTiming).mockImplementationOnce((to, _config, callback) => {
    finishExit = callback!;
    return to;
  });
  const order: string[] = [];
  const onCommit = jest.fn((direction: -1 | 1) => {
    order.push(`commit ${direction}`);
  });
  const onAction = jest.fn(async (direction: -1 | 1) => {
    order.push(`action ${direction}`);
  });
  const props = {
    cards,
    venue: 'cafe' as const,
    label: 'Cafe',
    turn: 0,
    onAction,
    onCommit,
  };
  const screen = await render(<ChallengeDeck {...props} />);
  await act(async () =>
    mockPanCallbacks.onEnd!({
      translationX: 100,
      translationY: 0,
      velocityX: 0,
    }),
  );
  expect(order).toEqual(['commit 1']);
  await act(async () => finishExit(true));
  expect(order).toEqual(['commit 1', 'action 1']);
  await screen.rerender(<ChallengeDeck {...props} disabled />);
  await fireEvent.press(screen.getByRole('button', { name: 'Skip challenge' }));
  expect(onCommit).toHaveBeenCalledTimes(1);
  await screen.unmount();
});
