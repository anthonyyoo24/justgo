jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../test-support/svg'),
);
jest.mock('expo-router', () => ({
  Link: ({ children }: { children: unknown }) => children,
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
import { flameSway, streakMotionEnd } from './motion';
import { flameArt } from './palette';
import { DeckHeader } from '../deck/DeckHeader';
import { StreakView } from './StreakView';

const hidden = { includeHiddenElements: true };
const keepGoing = 'Finish a challenge each day to keep it going.';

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

it('starts the streak on day 1 with one Continue button that calls back', async () => {
  const onContinue = jest.fn();
  const screen = await render(<StreakView days={1} onContinue={onContinue} />);
  expect(screen.getByText('Current streak')).toBeTruthy();
  expect(
    screen.getByRole('header', { name: 'Day 1 of your streak' }),
  ).toBeTruthy();
  expect(screen.getByText(`You started a streak.\n${keepGoing}`)).toBeTruthy();
  expect(screen.queryByText(/DAY STREAK/i)).toBeNull();
  expect(screen.getAllByRole('button')).toHaveLength(1);
  fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(onContinue).toHaveBeenCalledTimes(1);
});

it('counts a longer streak and keeps the flame out of the accessibility tree', async () => {
  const screen = await render(<StreakView days={4} onContinue={() => {}} />);
  expect(
    screen.getByRole('header', { name: 'Day 4 of your streak' }),
  ).toBeTruthy();
  expect(
    screen.getByText(`You are keeping your streak alive.\n${keepGoing}`),
  ).toBeTruthy();
  expect(screen.queryByTestId('streak-flame')).toBeNull();
  expect(screen.getByTestId('streak-flame', hidden)).toBeTruthy();
});

it('shows the final frame and starts no animation when motion is reduced', async () => {
  const timing = jest.spyOn(Animated, 'timing');
  const screen = await render(
    <MotionContext.Provider value={motion(true)}>
      <StreakView days={2} onContinue={() => {}} />
    </MotionContext.Provider>,
  );
  for (const id of ['streak-title', 'streak-action'])
    expect(opacityOf(screen.getByTestId(id))).toBe(1);
  expect(opacityOf(screen.getByTestId('streak-flame', hidden))).toBe(1);
  expect(timing).not.toHaveBeenCalled();
});

it('stays still outside the motion provider', async () => {
  const timing = jest.spyOn(Animated, 'timing');
  const screen = await render(<StreakView days={1} onContinue={() => {}} />);
  expect(opacityOf(screen.getByTestId('streak-title'))).toBe(1);
  expect(timing).not.toHaveBeenCalled();
});

it('grows the flame once, then sways it until the screen leaves', async () => {
  jest.useFakeTimers();
  const runs: {
    toValue: unknown;
    duration: unknown;
    start: jest.Mock;
    stop: jest.Mock;
  }[] = [];
  jest.spyOn(Animated, 'timing').mockImplementation((_value, config) => {
    const run = {
      toValue: config.toValue,
      duration: config.duration,
      start: jest.fn(),
      stop: jest.fn(),
      reset: jest.fn(),
      _isUsingNativeDriver: () => false,
    };
    runs.push(run);
    return run as unknown as Animated.CompositeAnimation;
  });
  const screen = await render(
    <MotionContext.Provider value={motion(false)}>
      <StreakView days={1} onContinue={() => {}} />
    </MotionContext.Provider>,
  );
  expect(opacityOf(screen.getByTestId('streak-title'))).toBe(0);
  expect(opacityOf(screen.getByTestId('streak-action'))).toBe(0);
  // Continue stays reachable while it rises into place.
  expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
  const show = runs.find((run) => run.toValue === streakMotionEnd);
  const idle = runs.find((run) => run.duration === flameSway.duration);
  expect(show?.start).toHaveBeenCalledTimes(1);
  expect(idle?.start).not.toHaveBeenCalled();
  await act(async () => jest.advanceTimersByTime(flameSway.start));
  expect(idle?.start).toHaveBeenCalled();
  await screen.unmount();
  expect(show?.stop).toHaveBeenCalled();
  expect(idle?.stop).toHaveBeenCalled();
});

it.each<Appearance>(['light', 'dark'])(
  'takes its ground, copy and button from the %s theme roles',
  async (appearance) => {
    const colors = themes[appearance].colors;
    const screen = await render(
      inTheme(appearance, <StreakView days={1} onContinue={() => {}} />),
    );
    expect(screen.getByTestId('streak-surface')).toHaveStyle({
      backgroundColor: colors.background,
    });
    expect(screen.getByText('Current streak')).toHaveStyle({
      color: colors.sectionLabel,
    });
    expect(screen.getByText('Day 1 of your streak')).toHaveStyle({
      color: colors.text,
    });
    expect(screen.getByText(`You started a streak.\n${keepGoing}`)).toHaveStyle(
      { color: colors.mutedText },
    );
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveStyle({
      backgroundColor: colors.primary,
    });
    const art = flameArt[appearance];
    const stops = screen.container
      .queryAll((node) => node.type === 'Stop')
      .map((stop) => stop.props.stopColor as string);
    expect(stops).toEqual(
      expect.arrayContaining([art.top, art.mid, art.bottom, art.core]),
    );
  },
);

it('gives every gradient its own id beside the deck header and a second streak', async () => {
  // Web keeps the deck in the DOM under the streak screen, so a shared id
  // would paint the flame with the deck chip's gradient.
  const screen = await render(
    <>
      <DeckHeader title="Gym" streak={1} scale={1} />
      <StreakView days={1} onContinue={() => {}} />
      <StreakView days={2} onContinue={() => {}} />
    </>,
  );
  const ids = screen.container
    .queryAll(
      (node) =>
        node.type === 'LinearGradient' || node.type === 'RadialGradient',
    )
    .map((node) => node.props.id as string);
  expect(ids.length).toBeGreaterThan(6);
  expect(new Set(ids).size).toBe(ids.length);
  const fills = screen.container
    .queryAll((node) => node.type === 'Path' || node.type === 'Rect')
    .map((node) => node.props.fill as unknown)
    .filter((fill): fill is string => typeof fill === 'string')
    .flatMap((fill) => /^url\(#(.+)\)$/.exec(fill)?.slice(1) ?? []);
  expect(fills.length).toBeGreaterThan(0);
  for (const id of fills) expect(ids).toContain(id);
});
