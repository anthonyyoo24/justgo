import { act, fireEvent, render } from '@testing-library/react-native';
import type { ChallengeStart } from '../controller';
import {
  Animated,
  AppState,
  StyleSheet,
  type AppStateStatus,
} from 'react-native';
import type { ReactNode } from 'react';
import {
  AppearanceContext,
  type AppearancePreferences,
} from '../../../platform/appearance/appearance';
import {
  MotionContext,
  type MotionPreferences,
} from '../../../platform/motion/motion';
import { themes, type Appearance } from '../../../theme/palettes';
import { ActiveChallenge, outcomeArmDelayMs } from './ActiveChallenge';
import { stopPaint } from '../../../theme/stop-paint';
jest.mock('expo-router', () => ({ Link: () => null }));
const mockFeedback = jest.fn();
jest.mock('../../../platform/haptics/haptics', () => ({
  useHapticFeedback: () => mockFeedback,
}));
jest.mock('../../../app-support/providers/AppProvider', () => ({}));
jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../test-support/svg'),
);
const attempt: ChallengeStart = {
  card: {
    id: 'GY-01',
    challengeId: 'gym-01',
    position: 0,
    subtext: null,
    levelId: 'level-1',
    venue: 'gym',
    text: 'Say hello to someone between sets.',
    durationSeconds: 300,
  },
  startedAt: '2026-09-24T20:00:00Z',
  startTimeZone: 'America/Toronto',
  turn: 0,
};
beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
  jest.setSystemTime(new Date('2026-09-24T20:06:00Z'));
});
afterEach(() => {
  jest.useRealTimers();
  mockFeedback.mockClear();
});
it('taps success once when the countdown reaches zero on screen', async () => {
  jest.setSystemTime(new Date('2026-09-24T20:04:58Z'));
  const screen = await render(
    <ActiveChallenge
      attempt={attempt}
      disabled={false}
      finish={async () => {}}
    />,
  );
  await act(async () => jest.advanceTimersByTime(1000));
  expect(mockFeedback).not.toHaveBeenCalled();
  await act(async () => jest.advanceTimersByTime(1000));
  expect(screen.getByText("Time's up. Give it a go.")).toBeTruthy();
  expect(mockFeedback.mock.calls).toEqual([['success']]);
  await act(async () => jest.advanceTimersByTime(5000));
  expect(mockFeedback).toHaveBeenCalledTimes(1);
});
it('stays quiet for an attempt that ran out before it opened or long ago', async () => {
  // Opened after its deadline.
  await render(
    <ActiveChallenge
      attempt={attempt}
      disabled={false}
      finish={async () => {}}
    />,
  );
  await act(async () => jest.advanceTimersByTime(3000));
  // Counting when the phone slept, then foregrounded a minute late.
  jest.setSystemTime(new Date('2026-09-24T20:04:50Z'));
  const late = await render(
    <ActiveChallenge
      attempt={attempt}
      disabled={false}
      finish={async () => {}}
    />,
  );
  jest.setSystemTime(new Date('2026-09-24T20:06:00Z'));
  await act(async () => jest.advanceTimersByTime(1000));
  expect(late.getByText("Time's up. Give it a go.")).toBeTruthy();
  expect(mockFeedback).not.toHaveBeenCalled();
});
it('shows time remaining before the deadline', async () => {
  jest.setSystemTime(new Date('2026-09-24T20:03:00Z'));
  const screen = await render(
    <ActiveChallenge
      attempt={attempt}
      disabled={false}
      finish={async () => {}}
    />,
  );
  expect(screen.getByText('2:00')).toBeTruthy();
  expect(screen.getByText('Time remaining')).toBeTruthy();
  expect(screen.getByLabelText('2 minutes 0 seconds remaining')).toBeTruthy();
});
it.each(['Give up', 'Completed'] as const)(
  'keeps outcomes explicit at zero and submits %s with one press',
  async (name) => {
    const finish = jest.fn(async () => {});
    const screen = await render(
      <ActiveChallenge attempt={attempt} disabled={false} finish={finish} />,
    );
    await act(() => jest.advanceTimersByTime(outcomeArmDelayMs));
    expect(screen.getByText('0:00')).toBeTruthy();
    expect(screen.getByText("Time's up. Give it a go.")).toBeTruthy();
    expect(screen.getByLabelText("Time's up. Give it a go.")).toBeTruthy();
    expect(finish).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name }));
    expect(finish).toHaveBeenCalledTimes(1);
    expect(finish).toHaveBeenCalledWith(
      name === 'Give up' ? 'given_up' : 'completed',
    );
    expect(screen.queryByText('Give up this challenge?')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Keep trying' })).toBeNull();
  },
);

// #562: with reduced motion the active view appears at once, so the second tap
// of a double tap on Accept challenge landed on Completed and saved a rep.
it.each(['Give up', 'Completed'] as const)(
  'ignores a %s press carried over from the accept gesture, then accepts one after the arm delay (#562)',
  async (name) => {
    const finish = jest.fn(async () => {});
    const screen = await render(
      <ActiveChallenge attempt={attempt} disabled={false} finish={finish} />,
    );
    const button = screen.getByRole('button', { name });
    expect(button).toBeDisabled();
    for (const view of button.queryAll((node) => node.type === 'View')) {
      expect(StyleSheet.flatten(view.props.style)?.opacity ?? 1).toBe(1);
    }
    await fireEvent.press(button);
    await act(() => jest.advanceTimersByTime(outcomeArmDelayMs - 1));
    await fireEvent.press(screen.getByRole('button', { name }));
    expect(finish).not.toHaveBeenCalled();
    await act(() => jest.advanceTimersByTime(1));
    expect(screen.getByRole('button', { name })).toBeEnabled();
    await fireEvent.press(screen.getByRole('button', { name }));
    expect(finish).toHaveBeenCalledTimes(1);
  },
);
it('blocks both outcomes during a save without dimming either button', async () => {
  const finish = jest.fn(async () => {});
  const screen = await render(
    <ActiveChallenge attempt={attempt} disabled finish={finish} />,
  );
  for (const name of ['Give up', 'Completed']) {
    const button = screen.getByRole('button', { name });
    expect(button).toBeDisabled();
    for (const view of button.queryAll((node) => node.type === 'View')) {
      expect(StyleSheet.flatten(view.props.style)?.opacity ?? 1).toBe(1);
    }
    await fireEvent.press(button);
  }
  expect(finish).not.toHaveBeenCalled();
  expect(screen.queryByText('Give up this challenge?')).toBeNull();
});
it('replaces completion contents with a spinner only when delayed feedback is visible', async () => {
  const finish = jest.fn(async () => {});
  const screen = await render(
    <ActiveChallenge attempt={attempt} disabled finish={finish} />,
  );
  expect(screen.getByText('Completed')).toBeTruthy();
  expect(screen.queryByTestId('completion-submit-spinner')).toBeNull();
  await screen.rerender(
    <ActiveChallenge
      attempt={attempt}
      disabled
      savingVisible
      finish={finish}
    />,
  );
  const button = screen.getByRole('button', { name: 'Saving completion' });
  expect(button.props.accessibilityState).toMatchObject({
    disabled: true,
    busy: true,
  });
  expect(screen.getByTestId('completion-submit-spinner')).toBeTruthy();
  expect(screen.queryByText('Completed')).toBeNull();
  expect(screen.queryByText('Saving…')).toBeNull();
  await act(() => jest.advanceTimersByTime(outcomeArmDelayMs));
  await fireEvent.press(button);
  expect(finish).not.toHaveBeenCalled();
  await screen.rerender(
    <ActiveChallenge attempt={attempt} disabled={false} finish={finish} />,
  );
  expect(screen.getByRole('button', { name: 'Completed' })).toBeEnabled();
  expect(screen.getByText('Completed')).toBeTruthy();
  expect(screen.queryByTestId('completion-submit-spinner')).toBeNull();
});
it('opens the gaps to board AC1N on a tall screen and keeps the minimums', async () => {
  const screen = await render(
    <ActiveChallenge
      attempt={attempt}
      disabled={false}
      finish={async () => {}}
    />,
  );
  // The test window is wider than 384, so board sizes apply unscaled.
  const gap = (name: string) =>
    StyleSheet.flatten(screen.getByTestId(`active-gap-${name}`).props.style);
  // Board AC1NNT draws the ring 44 below the status bar, the content's top
  // edge plus 4, then the prompt band 20 below it and the outcomes 130 below
  // that band.
  expect(gap('ring')).toMatchObject({ minHeight: 0, maxHeight: 40 });
  expect(gap('card')).toMatchObject({ minHeight: 12, maxHeight: 20 });
  expect(gap('outcomes')).toMatchObject({ minHeight: 34, maxHeight: 130 });
  expect(screen.queryByTestId('active-gap-streak')).toBeNull();
  // Board AC1N sets the prompt band 30 from each edge of its 390 frame. The
  // layout's 384 column leaves 3 on each side there and pads 16.8 more, so
  // the band's margin is what remains and the prompt wraps at 330.
  expect(
    StyleSheet.flatten(screen.getByTestId('active-challenge-card').props.style),
  ).toMatchObject({ minHeight: 250 });
  const band = StyleSheet.flatten(
    screen.getByTestId('active-challenge-card').props.style,
  ).marginHorizontal as number;
  expect((390 - 384) / 2 + 14 * 1.2 + band).toBeCloseTo(30);
  expect(390 - 2 * ((390 - 384) / 2 + 14 * 1.2 + band)).toBeCloseTo(330);
  // Growth in proportion to each gap's range opens them all together.
  for (const name of ['ring', 'card', 'outcomes'])
    expect(gap(name).flexGrow).toBe(gap(name).maxHeight - gap(name).minHeight);
});
it("gives the time and its caption board AC1N's 54 and 11 point line boxes, 10 apart", async () => {
  const screen = await render(
    <ActiveChallenge
      attempt={attempt}
      disabled={false}
      finish={async () => {}}
    />,
  );
  const time = StyleSheet.flatten(screen.getByText(/^\d+:\d\d$/).props.style);
  expect(time.lineHeight + 2 * time.marginVertical).toBe(54);
  const caption = StyleSheet.flatten(screen.getByText(/^Time/).props.style);
  // The caption takes the board's 10 gap and 11pt box, with its text centered
  // where the board's is, 15.5 below the time.
  expect(caption.marginTop + caption.lineHeight + caption.marginBottom).toBe(
    21,
  );
  expect(caption.marginTop + caption.lineHeight / 2).toBe(15.5);
});
it('splits the outcome row 142 : 196 at the default text size, as board AC1N lays it out', async () => {
  const dimensions = jest
    .spyOn(
      require('react-native') as typeof import('react-native'),
      'useWindowDimensions',
    )
    .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
  try {
    const screen = await render(
      <ActiveChallenge
        attempt={attempt}
        disabled={false}
        finish={async () => {}}
      />,
    );
    expect(
      ['Give up', 'Completed'].map(
        (name) =>
          StyleSheet.flatten(screen.getByRole('button', { name }).props.style)
            .flex,
      ),
    ).toEqual([142, 196]);
  } finally {
    dimensions.mockRestore();
  }
});
it('prints the time as minutes and two-digit seconds, as board AC1N does', async () => {
  jest.setSystemTime(new Date('2026-09-24T20:00:28Z'));
  const screen = await render(
    <ActiveChallenge
      attempt={attempt}
      disabled={false}
      finish={async () => {}}
    />,
  );
  expect(screen.getByText('4:32')).toBeTruthy();
  expect(screen.getByLabelText('4 minutes 32 seconds remaining')).toBeTruthy();
});

it('shows the whole of a long prompt under the venue pill', async () => {
  const text =
    'Make a friendly comment about the song to someone beside you on the dance floor.';
  const screen = await render(
    <ActiveChallenge
      attempt={{ ...attempt, card: { ...attempt.card, text } }}
      disabled={false}
      finish={async () => {}}
    />,
  );
  expect(screen.getByText(text).props.numberOfLines).toBeUndefined();
  expect(screen.getByText('Gym')).toBeTruthy();
  const card = StyleSheet.flatten(
    screen.getByTestId('active-challenge-card').props.style,
  );
  // A minimum, not a fixed height, so a longer prompt grows the band.
  expect(card.height).toBeUndefined();
  expect(card.minHeight).toBeGreaterThan(0);
});

const motion = (reduceMotion: boolean): MotionPreferences => ({
  reduceMotion,
  systemReduced: false,
  loading: false,
  saving: false,
  error: null,
  setReduced: async () => {},
});
function providers(appearance: Appearance, reduceMotion: boolean) {
  const theme: AppearancePreferences = {
    ...themes[appearance],
    loading: false,
    saving: false,
    error: null,
    setAppearance: async () => {},
  };
  return function Providers({ children }: { children: ReactNode }) {
    return (
      <AppearanceContext.Provider value={theme}>
        <MotionContext.Provider value={motion(reduceMotion)}>
          {children}
        </MotionContext.Provider>
      </AppearanceContext.Provider>
    );
  };
}
const circumference = 2 * Math.PI * 113;
// The ring and glow are hidden from assistive tech, so queries opt in.
const decorative = { includeHiddenElements: true };

it('draws the time left as an arc of the ring and only the track at zero', async () => {
  jest.setSystemTime(new Date('2026-09-24T20:03:45Z'));
  const screen = await render(
    <ActiveChallenge
      attempt={attempt}
      disabled={false}
      finish={async () => {}}
    />,
  );
  // 75 of 300 seconds are left, so the arc covers a quarter of the ring.
  expect(screen.getByText('1:15')).toBeTruthy();
  expect(
    screen.getByTestId('active-timer-arc', decorative).props.strokeDasharray,
  ).toBe(`${circumference / 4} ${circumference}`);
  await act(() => jest.advanceTimersByTime(75_000));
  expect(screen.getByText('0:00')).toBeTruthy();
  expect(screen.queryByTestId('active-timer-arc', decorative)).toBeNull();
  expect(screen.getByTestId('active-timer-track', decorative)).toBeTruthy();
});

it.each([
  ['dark', themes.dark.colors],
  ['light', themes.light.colors],
] as const)(
  'reads the ring, text and outcome colors from the %s theme',
  async (appearance, colors) => {
    const screen = await render(
      <ActiveChallenge
        attempt={attempt}
        disabled={false}
        finish={async () => {}}
      />,
      { wrapper: providers(appearance, true) },
    );
    jest.setSystemTime(new Date('2026-09-24T20:01:00Z'));
    await act(() => jest.advanceTimersByTime(1000));
    expect(
      screen.getByTestId('active-timer-arc', decorative).props.stroke,
    ).toBe(colors.timerRing);
    expect(
      screen.getByTestId('active-timer-track', decorative).props.stroke,
    ).toBe(colors.timerRingTrack);
    // Boards AC1N and AC1NC light the whole ring with soft drop-shadows, not a
    // wide band behind the arc.
    const shadow = screen.getByTestId('active-timer-shadow', decorative);
    const filterId = /^url\(#(.+)\)$/.exec(shadow.props.filter)![1];
    const filter = screen.container.queryAll(
      (node) => node.type === 'Filter' && node.props.id === filterId,
    )[0]!;
    expect(
      filter
        .queryAll((node) => node.type === 'FeDropShadow')
        .map((node) => [node.props.stdDeviation, node.props.floodColor]),
    ).toEqual(
      appearance === 'dark'
        ? [[5, 'rgba(252, 225, 203, 0.45)']]
        : [
            [2.5, 'rgba(233, 140, 106, 0.6)'],
            [8, 'rgba(244, 164, 108, 0.4)'],
          ],
    );
    expect(
      shadow
        .queryAll((node) => node.type === 'Circle')
        .map((node) => [node.props.stroke, node.props.strokeWidth]),
    ).toEqual([
      [colors.timerRingTrack, 10],
      [colors.timerRing, 10],
    ]);
    const color = (text: string) =>
      StyleSheet.flatten(screen.getByText(text).props.style).color;
    expect(color('Time remaining')).toBe(colors.timerRingLabel);
    expect(color('Give up')).toBe(colors.activeText);
    expect(color('Completed')).toBe(colors.onPrimary);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('active-completed-face').props.style,
      ),
    ).toMatchObject({
      backgroundColor: colors.primary,
      borderWidth: 0,
      minHeight: 54,
      boxShadow: `0 4px 0 ${colors.primaryLip}`,
    });
    expect(
      StyleSheet.flatten(screen.getByTestId('active-give-up-face').props.style),
    ).toMatchObject({
      backgroundColor: colors.secondary,
      borderColor: colors.secondaryBorder,
      borderWidth: 1.5,
      minHeight: 54,
      gap: 8,
    });
    // Boards AC1N and AC1NC draw an 18pt cross and a 20pt check on a 24 grid.
    const icon = (testID: string) => {
      const { width, height, viewBox } = screen.getByTestId(testID, {
        includeHiddenElements: true,
      }).props;
      return [width, height, viewBox];
    };
    expect(icon('active-give-up-icon')).toEqual([18, 18, '0 0 24 24']);
    expect(icon('active-completed-icon')).toEqual([20, 20, '0 0 24 24']);
    // Boards AC1N and AC1NC set the prompt on the ground, under an outlined
    // venue pill, with no card behind either.
    const band = StyleSheet.flatten(
      screen.getByTestId('active-challenge-card').props.style,
    );
    expect(band.backgroundColor).toBeUndefined();
    expect(band.borderWidth).toBeUndefined();
    expect(
      StyleSheet.flatten(
        screen.getByTestId('active-challenge-venue').props.style,
      ),
    ).toMatchObject({
      height: 36,
      borderWidth: 1.5,
      borderRadius: 999,
      borderColor:
        appearance === 'dark'
          ? 'rgba(249, 239, 232, 0.26)'
          : 'rgba(16, 44, 73, 0.22)',
    });
    expect(color('Gym')).toBe(colors.activeText);
    expect(
      StyleSheet.flatten(
        screen.getByText('Say hello to someone between sets.').props.style,
      ),
    ).toMatchObject({
      color: colors.activeText,
      fontWeight: '400',
      fontSize: 27,
      letterSpacing: -0.3,
    });
    const disc = screen.getByTestId('active-timer-disc', decorative);
    const discId = /^url\(#(.+)\)$/.exec(disc.props.fill)![1];
    const stops = screen.container
      .queryAll(
        (node) => node.type === 'RadialGradient' && node.props.id === discId,
      )[0]!
      .queryAll((node) => node.type === 'Stop');
    expect(
      stops.map((stop) => ({
        stopColor: stop.props.stopColor,
        stopOpacity: stop.props.stopOpacity,
      })),
    ).toEqual([
      stopPaint(colors.timerRingDisc),
      stopPaint(colors.timerRingDisc, 0.58),
      stopPaint(colors.timerRingDisc, 0),
    ]);
    // AC1NC rings the timer with a 380pt halo on its 236pt ring; AC1N has none.
    const halo = screen.queryByTestId('active-timer-halo', decorative);
    if (appearance === 'dark') {
      expect(halo).toBeNull();
      return;
    }
    const ring = StyleSheet.flatten(
      screen.getByTestId('active-timer-ring').props.style,
    );
    expect(StyleSheet.flatten(halo!.props.style).width).toBeCloseTo(
      (ring.width * 380) / 236,
    );
    const haloId = /^url\(#(.+)\)$/.exec(
      halo!.queryAll((node) => node.type === 'Circle')[0]!.props.fill,
    )![1];
    expect(
      screen.container
        .queryAll(
          (node) => node.type === 'RadialGradient' && node.props.id === haloId,
        )[0]!
        .queryAll((node) => node.type === 'Stop')
        .map((stop) => [
          stop.props.offset,
          stop.props.stopColor,
          stop.props.stopOpacity,
        ]),
    ).toEqual([
      [0.52, '#FFFCF8', 0],
      [0.64, '#F4A46C', 0.18],
      [0.78, '#FCE1CB', 0.26],
      [1, '#FCE1CB', 0],
    ]);
  },
);

it('gives each ring its own gradient ids', async () => {
  const screen = await render(
    <>
      <ActiveChallenge
        attempt={attempt}
        disabled={false}
        finish={async () => {}}
      />
      <ActiveChallenge
        attempt={attempt}
        disabled={false}
        finish={async () => {}}
      />
    </>,
  );
  const ids = screen.container
    .queryAll(
      (node) => node.type === 'RadialGradient' || node.type === 'Filter',
    )
    .map((node) => node.props.id as string);
  expect(ids).toHaveLength(4);
  expect(new Set(ids).size).toBe(4);
  for (const node of screen.getAllByTestId('active-timer-disc', decorative))
    expect(ids).toContain(/^url\(#(.+)\)$/.exec(node.props.fill)![1]);
  for (const node of screen.getAllByTestId('active-timer-shadow', decorative))
    expect(ids).toContain(/^url\(#(.+)\)$/.exec(node.props.filter)![1]);
});

it.each([
  ['motion allowed', false],
  ['reduced motion on', true],
  ['no motion preference', undefined],
] as const)(
  'holds the ring glow still, as boards AC1N and AC1NC draw it, with %s',
  async (_, reduceMotion) => {
    const loop = jest.spyOn(Animated, 'loop');
    const timing = jest.spyOn(Animated, 'timing');
    try {
      const screen = await render(
        <ActiveChallenge
          attempt={attempt}
          disabled={false}
          finish={async () => {}}
        />,
        reduceMotion === undefined
          ? undefined
          : { wrapper: providers('dark', reduceMotion) },
      );
      await act(() => jest.advanceTimersByTime(2600));
      expect(loop).not.toHaveBeenCalled();
      expect(timing).not.toHaveBeenCalled();
      expect(
        StyleSheet.flatten(
          screen.getByTestId('active-timer-glow', decorative).props.style,
        ).opacity ?? 1,
      ).toBe(1);
    } finally {
      loop.mockRestore();
      timing.mockRestore();
    }
  },
);

// Anthony: in navy the prompt, the venue pill's text and icon, and Give up's
// text and icon are white. Cream keeps the board's ink.
it.each([
  ['dark', '#FFFFFF'],
  ['light', themes.light.colors.text],
] as const)(
  'paints the %s prompt, venue pill and Give up',
  async (appearance, text) => {
    const screen = await render(
      <ActiveChallenge
        attempt={attempt}
        disabled={false}
        finish={async () => {}}
      />,
      { wrapper: providers(appearance, true) },
    );
    const color = (node: { props: { style?: unknown } }) =>
      StyleSheet.flatten(node.props.style as never).color;
    const strokes = (testID: string) =>
      new Set(
        screen
          .getByTestId(testID, decorative)
          .queryAll((node) => typeof node.props.stroke === 'string')
          .map((node) => node.props.stroke as string),
      );
    expect(color(screen.getByText(attempt.card.text))).toBe(text);
    expect(color(screen.getByText('Gym'))).toBe(text);
    expect(strokes('active-challenge-venue')).toEqual(new Set([text]));
    expect(color(screen.getByText('Give up'))).toBe(text);
    expect(strokes('active-give-up-icon')).toEqual(new Set([text]));
  },
);

it('updates once per second, recomputes on foreground and cleans up clock/listener ownership', async () => {
  jest.setSystemTime(new Date(attempt.startedAt));
  const remove = jest.fn();
  let foreground!: (state: AppStateStatus) => void;
  const listener = jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_, callback) => {
      foreground = callback;
      return { remove };
    });
  const screen = await render(
    <ActiveChallenge
      attempt={attempt}
      disabled={false}
      finish={async () => {}}
    />,
  );
  expect(screen.getByText('5:00')).toBeTruthy();
  await act(() => jest.advanceTimersByTime(500));
  expect(screen.getByText('5:00')).toBeTruthy();
  await act(() => jest.advanceTimersByTime(500));
  expect(screen.getByText('4:59')).toBeTruthy();
  await act(() => foreground('background'));
  jest.setSystemTime(new Date('2026-09-24T20:03:12Z'));
  await act(() => foreground('active'));
  expect(screen.getByText('1:48')).toBeTruthy();
  await screen.unmount();
  expect(remove).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
  listener.mockRestore();
});
