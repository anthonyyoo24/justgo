import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { Ground, type GroundBloomName } from './Ground';
import { AppearanceContext } from '../platform/appearance/appearance';
import { themes, type Appearance } from '../theme/palettes';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../test-support/svg'),
);

const hidden = { includeHiddenElements: true };

function draw(appearance: Appearance, bloom?: GroundBloomName) {
  return render(
    <AppearanceContext.Provider
      value={{
        ...themes[appearance],
        loading: false,
        saving: false,
        error: null,
        setAppearance: async () => {},
      }}
    >
      <Ground {...(bloom ? { bloom } : {})} />
    </AppearanceContext.Provider>,
  );
}

function gradientOf(screen: Awaited<ReturnType<typeof draw>>, testID: string) {
  const fill = screen.getByTestId(testID, hidden).props.fill as string;
  const id = /^url\(#(.+)\)$/.exec(fill)![1];
  const gradient = screen.container.queryAll(
    (node) => node.props.id === id,
  )[0]!;
  return {
    props: gradient.props,
    stops: gradient
      .queryAll((node) => node.type === 'Stop')
      .map((stop) => [
        Number(stop.props.offset),
        stop.props.stopColor,
        stop.props.stopOpacity,
      ]),
  };
}

it.each([
  ['light', ['#F9EFE8', '#F9EFE8', '#F8F0E9'], 1, 0.64],
  // Board A5 lights the navy top at 30% of #FCE1CB. iOS draws the alpha only
  // from `stopOpacity`, so the stop carries it there.
  ['dark', ['#1A3B5B', '#142F46', '#0B2133'], 0.3, 0.62],
] as const)(
  'paints the %s board ground: stops at 0, 42% and 100%, and a glow that fades at its reach',
  async (appearance, gradient, glowAlpha, reach) => {
    const screen = await draw(appearance);
    const linear = gradientOf(screen, 'screen-ground-fill');
    expect(linear.stops).toEqual([
      [0, gradient[0], 1],
      [0.42, gradient[1], 1],
      [1, gradient[2], 1],
    ]);
    const radial = gradientOf(screen, 'screen-ground-glow');
    expect(radial.stops).toEqual([
      [0, '#FCE1CB', glowAlpha],
      [reach, '#FCE1CB', 0],
    ]);
    // `radial-gradient(120% 55% at 50% -8%)` over a 55 x 120 box stretched to
    // the screen: a circle of radius 66 is 120% of the width and 55% of the
    // height.
    const svg = screen.container.queryAll((node) => node.type === 'Svg')[0]!;
    expect(svg.props).toMatchObject({
      viewBox: '0 0 55 120',
      preserveAspectRatio: 'none',
    });
    expect(radial.props).toMatchObject({
      gradientUnits: 'userSpaceOnUse',
      cx: 27.5,
      r: 66,
    });
    expect(radial.props.cy).toBeCloseTo(-9.6);
    expect(screen.queryByTestId('screen-ground-bloom', hidden)).toBeNull();
  },
);

it.each([
  ['light', 'progress', -6, 300, [0.74, 0.49]],
  ['dark', 'progress', 40, 300, [0.2]],
  ['light', 'active', -40, 540, [0.5, 0.33]],
  // AC1NNT, the no-title board, draws the navy bloom at 42.
  ['dark', 'active', 42, 420, [0.2]],
  ['light', 'reflection', -60, 500, [0.5, 0.33]],
  ['dark', 'reflection', 32, 380, [0.18]],
] as const)(
  'draws the %s %s bloom where its board does, 470pt wide and centered',
  async (appearance, bloom, top, height, alphas) => {
    const screen = await draw(appearance, bloom);
    const layer = screen.getByTestId('screen-ground-bloom', hidden);
    expect(StyleSheet.flatten(layer.props.style)).toMatchObject({
      position: 'absolute',
      left: '50%',
      marginLeft: -235,
      width: 470,
      top,
      height,
    });
    const fill = layer.queryAll((node) => node.type === 'Rect')[0]!.props
      .fill as string;
    const id = /^url\(#(.+)\)$/.exec(fill)![1];
    const stops = screen.container
      .queryAll((node) => node.props.id === id)[0]!
      .queryAll((node) => node.type === 'Stop')
      .map((stop) => stop.props.stopOpacity as number);
    // The fade's alpha lives in `stopOpacity`, the one alpha iOS draws.
    expect(stops).toEqual([...alphas, 0]);
  },
);
