import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { AppearanceContext } from '../../../platform/appearance/appearance';
import { themes, type Appearance } from '../../../theme/palettes';
import { DaySheet } from './DaySheet';
import { stopPaint } from '../../../theme/stop-paint';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../test-support/svg'),
);
jest.mock('../../../platform/motion/motion', () => ({
  useReduceMotion: () => true,
}));
jest.mock('./entries/useEntryMotion', () =>
  jest.requireActual('./entries/useEntryMotion.ts'),
);

const inTheme = (appearance: Appearance, ui: ReactElement) => (
  <AppearanceContext.Provider
    value={{
      ...themes[appearance],
      loading: false,
      saving: false,
      error: null,
      setAppearance: async () => {},
    }}
  >
    {ui}
  </AppearanceContext.Provider>
);

const sheet = (
  <DaySheet
    date="2026-10-10"
    loading={false}
    error={false}
    loadMoreError={false}
    hasMore={false}
    loadingMore={false}
    fetching={false}
    onClose={() => {}}
  />
);

// Boards D2 (navy) and D2C/D2EC (cream) draw the sheet material.
it.each([
  {
    appearance: 'dark',
    scrim: 'rgba(4, 14, 24, 0.58)',
    fill: ['#183856', '#11293F'],
    edge: 'rgba(249, 239, 232, 0.14)',
    edgeWidth: 1,
    shadow: '0px -18px 40px rgba(2, 10, 18, 0.45)',
    glow: ['rgba(252, 225, 203, 0.2)', 'rgba(252, 225, 203, 0)'],
    grabber: 'rgba(249, 239, 232, 0.28)',
    closeBorder: 'rgba(249, 239, 232, 0.2)',
    closeFill: 'transparent',
  },
  {
    appearance: 'light',
    scrim: 'rgba(16, 44, 73, 0.34)',
    fill: ['#F9EFE8', '#F9EFE8'],
    edge: '#E6D2C1',
    edgeWidth: 1.5,
    shadow: '0px -16px 36px rgba(60, 40, 25, 0.16)',
    glow: [
      'rgba(241, 164, 113, 0.5)',
      'rgba(246, 192, 152, 0.33)',
      'rgba(252, 225, 203, 0)',
    ],
    grabber: '#D9C6B5',
    closeBorder: '#E6D2C1',
    closeFill: '#FFFCF8',
  },
] as const)(
  'draws the $appearance Day sheet material from its theme roles',
  async ({ appearance, ...expected }) => {
    const screen = await render(inTheme(appearance, sheet));
    const panel = StyleSheet.flatten(
      screen.getByTestId('day-sheet-panel').props.style,
    );
    expect(
      StyleSheet.flatten(screen.getByTestId('day-sheet-backdrop').props.style)
        .backgroundColor,
    ).toBe(expected.scrim);
    expect(panel.backgroundColor).toBe(expected.fill[1]);
    expect(panel.boxShadow).toBe(expected.shadow);
    const material = screen.getByTestId('day-sheet-material', {
      includeHiddenElements: true,
    });
    expect(StyleSheet.flatten(material.props.style)).toMatchObject({
      borderTopLeftRadius: 32,
      borderTopRightRadius: 32,
      overflow: 'hidden',
    });
    const stops = material
      .queryAll((node) => node.type === 'Stop')
      .map((node) => ({
        stopColor: node.props.stopColor,
        stopOpacity: node.props.stopOpacity,
      }));
    expect(stops).toEqual(
      [...expected.fill, ...expected.glow].map((color) => stopPaint(color)),
    );
    expect(
      StyleSheet.flatten(
        screen.getByTestId('day-sheet-edge', { includeHiddenElements: true })
          .props.style,
      ),
    ).toMatchObject({
      borderColor: expected.edge,
      borderTopWidth: expected.edgeWidth,
    });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('day-sheet-grabber', {
          includeHiddenElements: true,
        }).props.style,
      ).backgroundColor,
    ).toBe(expected.grabber);
    const circle = screen
      .getByTestId('day-sheet-close')
      .queryAll(
        (node) =>
          node.type === 'View' &&
          StyleSheet.flatten(node.props.style)?.borderRadius !== undefined,
      )[0]!;
    expect(StyleSheet.flatten(circle.props.style)).toMatchObject({
      borderColor: expected.closeBorder,
      backgroundColor: expected.closeFill,
    });
  },
);

// Boards D2 and D2C center a 470 x 260 glow on the sheet, 40 past each side
// and 90 above the edge. The Svg fills that box instead of sizing itself to
// the sheet, which on the web drew it 390 wide and 40 left of center.
it.each(['dark', 'light'] as const)(
  'centers the %s Day sheet glow on the sheet',
  async (appearance) => {
    const screen = await render(inTheme(appearance, sheet));
    const glow = screen.getByTestId('day-sheet-glow', {
      includeHiddenElements: true,
    });
    expect(StyleSheet.flatten(glow.props.style)).toEqual({
      position: 'absolute',
      top: -90,
      left: -40,
      right: -40,
      height: 260,
    });
    const svg = glow.queryAll((node) => node.type === 'Svg')[0]!;
    expect(svg.props).toMatchObject({ width: '100%', height: '100%' });
    expect(svg.props.style).toBeUndefined();
  },
);

// Board D2's header: the title 22 below the grabber, the rep count 7 below
// the title, the divider 18 below the count and 20 from each sheet side, and a
// 16 close icon with a 2.3 stroke on a 24 grid.
it('lays out the Day sheet header on board D2 positions', async () => {
  const screen = await render(
    inTheme(
      'dark',
      <DaySheet
        date="2026-10-10"
        day={{ date: '2026-10-10', totalReps: 3, entries: [] }}
        loading={false}
        error={false}
        loadMoreError={false}
        hasMore={false}
        loadingMore={false}
        fetching={false}
        onClose={() => {}}
      />,
    ),
  );
  const style = (node: { props: { style?: unknown } }) =>
    StyleSheet.flatten(node.props.style as never) ?? {};
  const title = screen.getByTestId('day-title-text-layer');
  expect(style(title).marginTop).toBe(-6);
  expect(title.props.pointerEvents).toBe('none');
  expect(
    style(
      screen.getByTestId('day-sheet-grabber', { includeHiddenElements: true })
        .parent!,
    ).paddingTop,
  ).toBe(11);
  expect(style(screen.getByText('3 reps')).marginTop).toBe(5);
  expect(
    style(
      screen.getByTestId('day-sheet-divider', { includeHiddenElements: true }),
    ),
  ).toMatchObject({ marginTop: 17, marginHorizontal: -2 });
  const icon = screen.getByTestId('day-sheet-close-icon', {
    includeHiddenElements: true,
  });
  expect(icon.props).toMatchObject({
    width: 16,
    height: 16,
    viewBox: '0 0 24 24',
  });
  expect(
    icon.queryAll((node) => node.type === 'Path')[0]!.props.strokeWidth,
  ).toBe(2.3);
});
