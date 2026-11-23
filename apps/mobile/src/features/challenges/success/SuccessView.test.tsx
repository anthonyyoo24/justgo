jest.mock('../deck/useDeckProgress', () => ({
  useDeckProgress: () => mockProgress,
}));
import { act, fireEvent, render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { AppearanceContext } from '../../../platform/appearance/appearance';
import {
  MotionContext,
  type MotionPreferences,
} from '../../../platform/motion/motion';
import { themes, type Appearance } from '../../../theme/palettes';
import type { WeekDay } from '../deck/week';
import { successMotionEnd } from './motion';
import { statArt } from './palette';
import { SuccessView } from './SuccessView';

const hidden = { includeHiddenElements: true };
const day = (done: boolean) => ({ done }) as WeekDay;
let mockProgress: { streak: number; week: WeekDay[] | null } = {
  streak: 3,
  week: [true, true, false, true, true, false, false].map(day),
};

function motion(reduceMotion: boolean): MotionPreferences {
  return {
    reduceMotion,
    systemReduced: false,
    loading: false,
    saving: false,
    error: null,
    setReduced: async () => {},
  };
}

function inTheme(appearance: Appearance, view: ReactElement) {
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
      {view}
    </AppearanceContext.Provider>
  );
}

const opacityOf = (element: { props: { style?: unknown } }) =>
  StyleSheet.flatten(element.props.style as never).opacity;

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('celebrates with one Continue button that calls back', async () => {
  const onContinue = jest.fn();
  const screen = await render(<SuccessView onContinue={onContinue} />);
  expect(screen.getByRole('header', { name: 'That’s a win!' })).toBeTruthy();
  expect(
    screen.getByText(
      'You followed through on your challenge.\nTake a moment to enjoy it.',
    ),
  ).toBeTruthy();
  expect(screen.getAllByRole('button')).toHaveLength(1);
  fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(onContinue).toHaveBeenCalledTimes(1);
});

it('shows the final frame with no confetti or turning rays when motion is reduced', async () => {
  const timing = jest.spyOn(Animated, 'timing');
  const screen = await render(
    <MotionContext.Provider value={motion(true)}>
      <SuccessView onContinue={() => {}} />
    </MotionContext.Provider>,
  );
  for (const id of ['success-title', 'success-message', 'success-action'])
    expect(opacityOf(screen.getByTestId(id))).toBe(1);
  expect(opacityOf(screen.getByTestId('success-badge', hidden))).toBe(1);
  expect(screen.queryByTestId('success-confetti', hidden)).toBeNull();
  expect(timing).not.toHaveBeenCalled();
});

it('stays still outside the motion provider', async () => {
  const timing = jest.spyOn(Animated, 'timing');
  const screen = await render(<SuccessView onContinue={() => {}} />);
  expect(opacityOf(screen.getByTestId('success-title'))).toBe(1);
  expect(screen.queryByTestId('success-confetti', hidden)).toBeNull();
  expect(timing).not.toHaveBeenCalled();
});

it('holds the first frame until it plays, then runs the timeline once with confetti', async () => {
  const runs: { toValue: unknown; start: jest.Mock; stop: jest.Mock }[] = [];
  jest.spyOn(Animated, 'timing').mockImplementation((_value, config) => {
    const run = {
      toValue: config.toValue,
      start: jest.fn(),
      stop: jest.fn(),
      reset: jest.fn(),
      _isUsingNativeDriver: () => false,
    };
    runs.push(run);
    return run as unknown as Animated.CompositeAnimation;
  });
  const view = (playing: boolean) => (
    <MotionContext.Provider value={motion(false)}>
      <SuccessView onContinue={() => {}} playing={playing} />
    </MotionContext.Provider>
  );
  const screen = await render(view(false));
  expect(opacityOf(screen.getByTestId('success-title'))).toBe(0);
  expect(opacityOf(screen.getByTestId('success-action'))).toBe(0);
  expect(opacityOf(screen.getByTestId('success-badge', hidden))).toBe(0);
  expect(screen.queryByTestId('success-confetti', hidden)).toBeNull();
  expect(runs).toHaveLength(0);

  const loop = jest.spyOn(Animated, 'loop');
  await screen.rerender(view(true));
  const show = runs.find((run) => run.toValue === successMotionEnd);
  expect(show?.start).toHaveBeenCalledTimes(1);
  // The rays turn on the same clock, so they stop with it instead of looping.
  expect(runs).toHaveLength(1);
  expect(loop).not.toHaveBeenCalled();
  expect(screen.getByTestId('success-confetti', hidden)).toBeTruthy();
  // Continue stays reachable while it rises into place.
  expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();

  // The burst unmounts once the timeline finishes.
  const finish = show?.start.mock.calls[0]?.[0] as
    ((result: { finished: boolean }) => void) | undefined;
  await act(async () => finish?.({ finished: true }));
  expect(screen.queryByTestId('success-confetti', hidden)).toBeNull();

  await screen.unmount();
  expect(show?.stop).toHaveBeenCalled();
});

it.each<Appearance>(['light', 'dark'])(
  'takes its ground, copy and button from the %s theme roles',
  async (appearance) => {
    const colors = themes[appearance].colors;
    const screen = await render(
      inTheme(appearance, <SuccessView onContinue={() => {}} />),
    );
    expect(screen.getByTestId('success-surface')).toHaveStyle({
      backgroundColor: colors.background,
    });
    expect(screen.getByText('That’s a win!')).toHaveStyle({
      color: colors.text,
    });
    expect(
      screen.getByText(
        'You followed through on your challenge.\nTake a moment to enjoy it.',
      ),
    ).toHaveStyle({ color: colors.supportingText });
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveStyle({
      backgroundColor: colors.primary,
    });
    expect(screen.getByText('Continue')).toHaveStyle({
      color: colors.onPrimary,
    });
  },
);

it('shows the streak and this week as cards the screen reader can read', async () => {
  const screen = await render(<SuccessView onContinue={() => {}} />);
  expect(screen.getByLabelText('Streak, 3 days')).toBeTruthy();
  expect(screen.getByLabelText('This week, 4 of 7')).toBeTruthy();
  expect(screen.getByText('3 days')).toBeTruthy();
  expect(screen.getByText('4 of 7')).toBeTruthy();
});

it('says 1 day for a new streak', async () => {
  mockProgress = { streak: 1, week: [true, false].map(day) };
  const screen = await render(<SuccessView onContinue={() => {}} />);
  expect(screen.getByLabelText('Streak, 1 day')).toBeTruthy();
  expect(screen.getByLabelText('This week, 1 of 7')).toBeTruthy();
  mockProgress = {
    streak: 3,
    week: [true, true, false, true, true, false, false].map(day),
  };
});

it('keeps the card row empty while saved activity loads', async () => {
  mockProgress = { streak: 0, week: null };
  const screen = await render(<SuccessView onContinue={() => {}} />);
  expect(screen.getByTestId('success-stats')).toBeTruthy();
  expect(screen.queryByTestId('success-stat-streak')).toBeNull();
  mockProgress = {
    streak: 3,
    week: [true, true, false, true, true, false, false].map(day),
  };
});

it('pops the cards in and counts their values up while it plays', async () => {
  jest.useFakeTimers();
  jest.spyOn(Animated, 'timing').mockImplementation(
    () =>
      ({
        start: jest.fn(),
        stop: jest.fn(),
        reset: jest.fn(),
        _isUsingNativeDriver: () => false,
      }) as unknown as Animated.CompositeAnimation,
  );
  const screen = await render(
    <MotionContext.Provider value={motion(false)}>
      <SuccessView onContinue={() => {}} />
    </MotionContext.Provider>,
  );
  expect(opacityOf(screen.getByTestId('success-stat-streak'))).toBe(0);
  expect(screen.getByText('1 day')).toBeTruthy();
  expect(screen.getByText('1 of 7')).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(successMotionEnd + 100));
  expect(screen.getByText('3 days')).toBeTruthy();
  expect(screen.getByText('4 of 7')).toBeTruthy();
});

it.each<Appearance>(['light', 'dark'])(
  'draws the cards in the board colors in %s',
  async (appearance) => {
    const art = statArt[appearance];
    const screen = await render(
      inTheme(appearance, <SuccessView onContinue={() => {}} />),
    );
    expect(screen.getByTestId('success-stat-streak')).toHaveStyle({
      backgroundColor: art.streak,
    });
    expect(screen.getByTestId('success-stat-week')).toHaveStyle({
      backgroundColor: art.week,
    });
    expect(screen.getByText('3 days')).toHaveStyle({
      color: art.value ?? art.streak,
    });
  },
);
