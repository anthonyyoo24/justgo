jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../test-support/svg'),
);
jest.mock('expo-router', () => ({
  Link: ({ children }: { children: unknown }) => children,
}));
const mockFeedback = jest.fn();
jest.mock('../../../platform/haptics/haptics', () => ({
  useHapticFeedback: () => mockFeedback,
}));
import { act, fireEvent, render, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { AppearanceContext } from '../../../platform/appearance/appearance';
import {
  MotionContext,
  type MotionPreferences,
} from '../../../platform/motion/motion';
import { themes, type Appearance } from '../../../theme/palettes';
import { flame, streakMotionEnd } from './motion';
import { flameArt, weekArt } from './palette';
import { OpenersHeader } from '../deck/OpenersHeader';
import { challengeWeek } from '../deck/week';
import { StreakView } from './StreakView';

const hidden = { includeHiddenElements: true };
const keepGoing = 'Finish an opener each day to keep it going.';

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

// Wednesday the 25th, after going out Monday, Tuesday and today.
const week = challengeWeek(
  '2026-11-25',
  new Set(['2026-11-23', '2026-11-24', '2026-11-25']),
);

const opacityOf = (element: { props: { style?: unknown } }) =>
  StyleSheet.flatten(element.props.style as never).opacity;

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  mockFeedback.mockClear();
});

it('taps once as today joins the week, and plays Fanfare on a milestone', async () => {
  jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
  const first = await render(
    <MotionContext.Provider value={motion(false)}>
      <StreakView days={4} week={week} onContinue={() => {}} />
    </MotionContext.Provider>,
  );
  await act(async () => jest.advanceTimersByTime(3100));
  expect(mockFeedback).not.toHaveBeenCalled();
  await act(async () => jest.advanceTimersByTime(100));
  expect(mockFeedback.mock.calls).toEqual([['selection']]);
  await act(async () => jest.advanceTimersByTime(streakMotionEnd));
  expect(mockFeedback).toHaveBeenCalledTimes(1);
  await first.unmount();
  mockFeedback.mockClear();
  await render(
    <MotionContext.Provider value={motion(true)}>
      <StreakView days={7} week={week} onContinue={() => {}} />
    </MotionContext.Provider>,
  );
  expect(mockFeedback.mock.calls).toEqual([['milestone']]);
});

it('starts the streak on day 1 with one Continue button that calls back', async () => {
  const onContinue = jest.fn();
  const screen = await render(
    <StreakView days={1} week={week} onContinue={onContinue} />,
  );
  expect(screen.queryByText('Current streak')).toBeNull();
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
  const screen = await render(
    <StreakView days={4} week={week} onContinue={() => {}} />,
  );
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
      <StreakView days={2} week={week} onContinue={() => {}} />
    </MotionContext.Provider>,
  );
  for (const id of ['streak-title', 'streak-action'])
    expect(opacityOf(screen.getByTestId(id))).toBe(1);
  expect(opacityOf(screen.getByTestId('streak-flame', hidden))).toBe(1);
  expect(timing).not.toHaveBeenCalled();
});

it('stays still outside the motion provider', async () => {
  const timing = jest.spyOn(Animated, 'timing');
  const screen = await render(
    <StreakView days={1} week={week} onContinue={() => {}} />,
  );
  expect(opacityOf(screen.getByTestId('streak-title'))).toBe(1);
  expect(timing).not.toHaveBeenCalled();
});

const outerPath = (screen: Awaited<ReturnType<typeof render>>) =>
  screen.getByTestId('streak-flame-outer', hidden).props.d as string;

it('morphs the flame, bursts and sheds embers, then settles at rest when the scene ends', async () => {
  jest.useFakeTimers();
  const runs: { toValue: unknown; start: jest.Mock; stop: jest.Mock }[] = [];
  const loop = jest.spyOn(Animated, 'loop');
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
  const screen = await render(
    <MotionContext.Provider value={motion(false)}>
      <StreakView days={1} week={week} onContinue={() => {}} />
    </MotionContext.Provider>,
  );
  expect(opacityOf(screen.getByTestId('streak-title'))).toBe(0);
  expect(opacityOf(screen.getByTestId('streak-week'))).toBe(0);
  expect(opacityOf(screen.getByTestId('streak-action'))).toBe(0);
  // Continue stays reachable while it rises into place.
  expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
  const show = runs.find((run) => run.toValue === streakMotionEnd);
  expect(show?.start).toHaveBeenCalledTimes(1);

  await act(async () => jest.advanceTimersByTime(1900));
  expect(outerPath(screen)).not.toBe(flame.outer);
  expect(screen.getByTestId('streak-particles', hidden)).toBeTruthy();

  await act(async () => jest.advanceTimersByTime(streakMotionEnd));
  expect(outerPath(screen)).toBe(flame.outer);
  expect(screen.queryByTestId('streak-particles', hidden)).toBeNull();
  // Nothing keeps moving after the scene, as the board's clock stops there.
  expect(loop).not.toHaveBeenCalled();
  await screen.unmount();
  expect(show?.stop).toHaveBeenCalled();
});

it('rests the flame with no particles when motion is reduced', async () => {
  const screen = await render(
    <MotionContext.Provider value={motion(true)}>
      <StreakView days={3} week={week} onContinue={() => {}} />
    </MotionContext.Provider>,
  );
  expect(outerPath(screen)).toBe(flame.outer);
  expect(screen.queryByTestId('streak-particles', hidden)).toBeNull();
  expect(opacityOf(screen.getByTestId('streak-today-flame', hidden))).toBe(1);
});

it('lists this week with a flame in each day out and today in the primary ring', async () => {
  const colors = themes.dark.colors;
  const screen = await render(
    inTheme('dark', <StreakView days={3} week={week} onContinue={() => {}} />),
  );
  const list = screen.getByLabelText('This week');
  expect(
    within(list)
      .getAllByRole('listitem')
      .map((item) => item.props.accessibilityLabel),
  ).toEqual([
    'SUN 22, no opener',
    'MON 23, went out',
    'TUE 24, went out',
    'WED 25, today, went out',
    'THU 26',
    'FRI 27',
    'SAT 28',
  ]);
  expect(screen.getByTestId('streak-ring-2026-11-25')).toHaveStyle({
    borderColor: colors.primary,
    backgroundColor: colors.chip,
  });
  expect(screen.getByTestId('streak-ring-2026-11-24')).toHaveStyle({
    borderColor: colors.ring,
  });
  expect(screen.getByTestId('streak-ring-2026-11-26')).toHaveStyle({
    borderColor: weekArt.dark.ring,
  });
  expect(screen.getByText('WED')).toHaveStyle({ color: colors.primary });
  expect(screen.getByText('THU')).toHaveStyle({
    color: weekArt.dark.quietName,
  });
  for (const date of ['2026-11-22', '2026-11-26'])
    expect(screen.getByTestId(`streak-ring-${date}`).children).toHaveLength(0);
});

it.each<Appearance>(['light', 'dark'])(
  'takes its ground, copy and button from the %s theme roles',
  async (appearance) => {
    const colors = themes[appearance].colors;
    const screen = await render(
      inTheme(
        appearance,
        <StreakView days={1} week={week} onContinue={() => {}} />,
      ),
    );
    expect(screen.getByTestId('streak-surface')).toHaveStyle({
      backgroundColor: colors.background,
    });
    expect(screen.getByText('Day 1 of your streak')).toHaveStyle({
      color: colors.text,
    });
    expect(screen.getByText(`You started a streak.\n${keepGoing}`)).toHaveStyle(
      { color: colors.supportingText },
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

it('gives every gradient its own id beside the Openers header and a second streak', async () => {
  // Web keeps the Openers page in the DOM under the streak screen, so a shared id
  // would paint one flame with the other's gradient.
  const screen = await render(
    <>
      <OpenersHeader streak={1} onStreak={() => {}} />
      <StreakView days={1} week={week} onContinue={() => {}} />
      <StreakView days={2} week={week} onContinue={() => {}} />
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

it.each<Appearance>(['light', 'dark'])(
  'draws the shared %s screen ground, so it fills the padded surface on iOS',
  async (appearance) => {
    const screen = await render(
      inTheme(
        appearance,
        <StreakView days={1} week={week} onContinue={() => {}} />,
      ),
    );
    // A percentage-sized Svg resolves against the surface's padded inner box
    // on iOS and stopped short of the bottom edge, leaving a band of the flat
    // background behind Continue. The shared ground sizes an absolute layer.
    const ground = screen.getByTestId('screen-ground', hidden);
    expect(StyleSheet.flatten(ground.props.style)).toEqual(
      StyleSheet.flatten(StyleSheet.absoluteFill),
    );
  },
);
