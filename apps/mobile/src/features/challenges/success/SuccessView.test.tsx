jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../test-support/svg'),
);
import { act, fireEvent, render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { AppearanceContext } from '../../../platform/appearance/appearance';
import {
  MotionContext,
  type MotionPreferences,
} from '../../../platform/motion/motion';
import { themes, type Appearance } from '../../../theme/palettes';
import { successMotionEnd } from './motion';
import { SuccessView } from './SuccessView';

const hidden = { includeHiddenElements: true };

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
      'You followed through on your opener.\nTake a moment to enjoy it.',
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
        'You followed through on your opener.\nTake a moment to enjoy it.',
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

it('shows no stat cards, leaving the streak to the streak screen (#634)', async () => {
  const screen = await render(<SuccessView onContinue={() => {}} />);
  expect(screen.queryByTestId('success-stats', hidden)).toBeNull();
  expect(screen.queryByText('STREAK', hidden)).toBeNull();
  expect(screen.queryByText('THIS WEEK', hidden)).toBeNull();
});

it.each<Appearance>(['light', 'dark'])(
  'draws the shared %s screen ground, so it fills the padded surface on iOS',
  async (appearance) => {
    const screen = await render(
      inTheme(appearance, <SuccessView onContinue={() => {}} />),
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

it.each([
  // Motion boards gMSr/gMSg (navy) and gMSCr/gMSCg (cream): the rays keep half
  // their alpha at 55% and the halo disc keeps 46% of its alpha at its edge.
  ['dark', 0.33, 0.2],
  ['light', 0.5, 0.28],
] as const)(
  'paints the %s rays and halo with the motion board stops',
  async (appearance, rayAlpha, glowAlpha) => {
    const screen = await render(
      inTheme(appearance, <SuccessView onContinue={() => {}} />),
    );
    const stopsOf = (id: string) =>
      screen.container
        .queryAll((node) => node.props.id === id)[0]!
        .queryAll((node) => node.type === 'Stop')
        .map((stop) => [
          Number(stop.props.offset),
          Math.round((stop.props.stopOpacity as number) * 1000) / 1000,
        ]);
    expect(stopsOf('success-ray-fade')).toEqual([
      [0, rayAlpha],
      [0.55, Math.round(rayAlpha * 500) / 1000],
      [1, 0],
    ]);
    expect(stopsOf('success-ray-glow')).toEqual([
      [0, glowAlpha],
      [0.93, Math.round(glowAlpha * 500) / 1000],
      [1, Math.round(glowAlpha * 460) / 1000],
    ]);
  },
);

it.each<Appearance>(['light', 'dark'])(
  'draws the %s badge as the motion board does, with a soft-cornered face and a thin outline over it',
  async (appearance) => {
    const screen = await render(
      inTheme(appearance, <SuccessView onContinue={() => {}} />),
    );
    const paths = screen
      .getByTestId('success-badge', hidden)
      .queryAll((node) => node.type === 'Path')
      .map(({ props }) => ({
        fill: props.fill as unknown,
        stroke: props.stroke as unknown,
        strokeWidth: props.strokeWidth as unknown,
        strokeLinejoin: props.strokeLinejoin as unknown,
      }));
    // Boards JG-Motion-Success and JG-Motion-SuccessC: shadow, face, outline, check.
    expect(paths).toEqual([
      {
        fill: '#F2BF9D',
        stroke: '#F2BF9D',
        strokeWidth: 16.8,
        strokeLinejoin: 'round',
      },
      {
        fill: 'url(#success-badge-face)',
        stroke: 'url(#success-badge-face)',
        strokeWidth: 16.8,
        strokeLinejoin: 'round',
      },
      {
        fill: 'none',
        stroke: 'rgba(255, 252, 248, 0.7)',
        strokeWidth: 2.4,
        strokeLinejoin: 'round',
      },
      {
        fill: 'none',
        stroke: '#102C49',
        strokeWidth: 8.4,
        strokeLinejoin: 'round',
      },
    ]);
  },
);
