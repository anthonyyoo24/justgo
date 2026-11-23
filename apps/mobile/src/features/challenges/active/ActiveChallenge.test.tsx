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
import { ChallengeCard } from '../deck/ChallengeDeck';
import { ActiveChallenge, outcomeArmDelayMs } from './ActiveChallenge';
import { glowBreathMs } from './TimerRing';
jest.mock('expo-router', () => ({ Link: () => null }));
jest.mock('../../../app-support/providers/AppProvider', () => ({}));
jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../test-support/svg'),
);
jest.mock('../deck/ChallengeDeck', () => ({
  ChallengeCard: jest.fn(() => null),
}));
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
afterEach(() => jest.useRealTimers());
it('shows time remaining before the deadline', async () => {
  jest.setSystemTime(new Date('2026-09-24T20:03:00Z'));
  const screen = await render(
    <ActiveChallenge
      attempt={attempt}
      disabled={false}
      finish={async () => {}}
    />,
  );
  expect(screen.getByText('02:00')).toBeTruthy();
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
    expect(screen.getByText('00:00')).toBeTruthy();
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
it('leaves extra space between the active card and outcome buttons', async () => {
  const screen = await render(
    <ActiveChallenge
      attempt={attempt}
      disabled={false}
      finish={async () => {}}
    />,
  );
  expect(
    StyleSheet.flatten(screen.getByTestId('active-outcomes').props.style)
      ?.marginTop,
  ).toBeGreaterThanOrEqual(12);
});
it('passes the accepted queue turn to the active card', async () => {
  const screen = await render(
    <ActiveChallenge
      attempt={attempt}
      turn={5}
      disabled={false}
      finish={async () => {}}
    />,
  );
  expect(jest.mocked(ChallengeCard).mock.lastCall?.[0]).toMatchObject({
    card: attempt.card,
    turn: 5,
  });
  await screen.rerender(
    <ActiveChallenge
      attempt={attempt}
      turn={6}
      disabled
      finish={async () => {}}
    />,
  );
  expect(jest.mocked(ChallengeCard).mock.lastCall?.[0]).toMatchObject({
    card: attempt.card,
    turn: 5,
  });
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
  expect(screen.getByText('01:15')).toBeTruthy();
  expect(
    screen.getByTestId('active-timer-arc', decorative).props.strokeDasharray,
  ).toBe(`${circumference / 4} ${circumference}`);
  await act(() => jest.advanceTimersByTime(75_000));
  expect(screen.getByText('00:00')).toBeTruthy();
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
        streak={{ days: 6, grows: true }}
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
    const color = (text: string) =>
      StyleSheet.flatten(screen.getByText(text).props.style).color;
    expect(color('Time remaining')).toBe(colors.timerRingLabel);
    expect(color('Finish it to make your streak 6 days.')).toBe(
      colors.supportingText,
    );
    expect(color('Give up')).toBe(colors.text);
    expect(color('Completed')).toBe(colors.onPrimary);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('active-completed-face').props.style,
      ),
    ).toMatchObject({
      backgroundColor: colors.primary,
      boxShadow: `0 4px 0 ${colors.primaryLip}`,
    });
    expect(
      StyleSheet.flatten(screen.getByTestId('active-give-up-face').props.style)
        .borderColor,
    ).toBe(colors.outline);
  },
);

it('says how finishing changes the streak and hides the line while history loads', async () => {
  const props = {
    attempt,
    disabled: false,
    finish: async () => {},
  };
  const screen = await render(
    <ActiveChallenge {...props} streak={{ days: 1, grows: true }} />,
  );
  expect(screen.getByText('Finish it to make your streak 1 day.')).toBeTruthy();
  await screen.rerender(
    <ActiveChallenge {...props} streak={{ days: 4, grows: false }} />,
  );
  expect(screen.getByText('Your streak is 4 days.')).toBeTruthy();
  await screen.rerender(<ActiveChallenge {...props} streak={null} />);
  expect(screen.queryByText(/streak/)).toBeNull();
});

it('breathes the ring glow when motion is allowed and stops it on unmount', async () => {
  const loop = jest.spyOn(Animated, 'loop');
  try {
    const screen = await render(
      <ActiveChallenge
        attempt={attempt}
        disabled={false}
        finish={async () => {}}
      />,
      { wrapper: providers('dark', false) },
    );
    expect(loop).toHaveBeenCalledTimes(1);
    const breathing = loop.mock.results[0]!
      .value as Animated.CompositeAnimation;
    const stop = jest.spyOn(breathing, 'stop');
    await act(() => jest.advanceTimersByTime(glowBreathMs));
    await screen.unmount();
    expect(stop).toHaveBeenCalledTimes(1);
    // Stopping flushes one last animation frame, then nothing reschedules.
    await act(() => jest.advanceTimersByTime(16));
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    loop.mockRestore();
  }
});

it.each([
  ['with reduced motion on', true],
  ['with no motion preference', undefined],
] as const)('holds the ring glow still %s', async (_, reduceMotion) => {
  const loop = jest.spyOn(Animated, 'loop');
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
    await act(() => jest.advanceTimersByTime(glowBreathMs));
    expect(loop).not.toHaveBeenCalled();
    expect(
      StyleSheet.flatten(
        screen.getByTestId('active-timer-glow', decorative).props.style,
      ).opacity,
    ).toBe(1);
  } finally {
    loop.mockRestore();
  }
});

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
  expect(screen.getByText('05:00')).toBeTruthy();
  await act(() => jest.advanceTimersByTime(500));
  expect(screen.getByText('05:00')).toBeTruthy();
  await act(() => jest.advanceTimersByTime(500));
  expect(screen.getByText('04:59')).toBeTruthy();
  await act(() => foreground('background'));
  jest.setSystemTime(new Date('2026-09-24T20:03:12Z'));
  await act(() => foreground('active'));
  expect(screen.getByText('01:48')).toBeTruthy();
  await screen.unmount();
  expect(remove).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
  listener.mockRestore();
});
