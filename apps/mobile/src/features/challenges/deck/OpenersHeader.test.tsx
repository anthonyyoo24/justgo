import { fireEvent, render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { OpenersHeader } from './OpenersHeader';
import { AppearanceContext } from '../../../platform/appearance/appearance';
import { themes } from '../../../theme/palettes';
import { stopPaint } from '../../../theme/stop-paint';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../test-support/svg'),
);
const mockHrefs: string[] = [];
const mockLinkStyles: unknown[] = [];
jest.mock('expo-router', () => {
  const { cloneElement } = require('react');
  return {
    Link: ({ href, children }: { href: string; children: ReactElement }) => {
      mockHrefs.push(href);
      mockLinkStyles.push((children.props as { style?: unknown }).style);
      return cloneElement(children, { href });
    },
  };
});

const inTheme = (appearance: 'light' | 'dark', ui: ReactNode) => (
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

it('names the streak, the hidden heading and the Settings link', async () => {
  const onStreak = jest.fn();
  const screen = await render(<OpenersHeader streak={5} onStreak={onStreak} />);
  await fireEvent.press(screen.getByRole('button', { name: '5-day streak' }));
  expect(onStreak).toHaveBeenCalledTimes(1);
  expect(screen.getByText('5')).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Find an opener' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Open Settings' })).toBeTruthy();
  expect(mockHrefs.at(-1)).toBe('/settings');
  // Link's asChild Slot throws on a style array on web.
  expect(Array.isArray(mockLinkStyles.at(-1))).toBe(false);
  // The heading is clipped, not faded, so VoiceOver still reaches it.
  const heading = StyleSheet.flatten(
    screen.getByText('Find an opener').props.style,
  );
  expect(heading).toMatchObject({ width: 1, height: 1, overflow: 'hidden' });
  expect(heading.opacity).toBeUndefined();
});

it.each(['light', 'dark'] as const)(
  'paints the %s header from its theme roles',
  async (appearance) => {
    const theme = themes[appearance].colors;
    const screen = await render(
      inTheme(appearance, <OpenersHeader streak={3} onStreak={() => {}} />),
    );
    expect(screen.getByRole('button', { name: '3-day streak' })).toHaveStyle({
      backgroundColor: theme.openers.streakFill,
      borderColor: theme.openers.streakBorder,
      borderWidth: 1.5,
      paddingLeft: 7.5,
      paddingRight: 13.5,
      minHeight: 46,
    });
    expect(screen.getByRole('link', { name: 'Open Settings' })).toHaveStyle({
      backgroundColor: theme.openers.control,
      width: 46,
      height: 46,
    });
    // Anthony asked for every text and icon on the Openers page in white in
    // navy only; cream keeps the board's navy ink. The streak fire keeps the
    // boards' colors.
    const foreground = { light: '#102C49', dark: '#FFFFFF' }[appearance];
    expect(theme.openers.foreground).toBe(foreground);
    expect(StyleSheet.flatten(screen.getByText('3').props.style).color).toBe(
      foreground,
    );
    // In cream the board's peach pill vanished into the peach glow, so it
    // takes the Settings gear's fill and no outline (Anthony's note).
    if (appearance === 'light')
      expect(theme.openers).toMatchObject({
        streakFill: 'rgba(16, 44, 73, 0.07)',
        streakBorder: 'rgba(16, 44, 73, 0)',
      });
    const paints = (testID: string, kinds: string[], key: 'fill' | 'stroke') =>
      screen
        .getByTestId(testID, { includeHiddenElements: true })
        .queryAll((node) => kinds.includes(node.type as string))
        .map((node) => node.props[key] as string);
    const flame = screen.getByTestId('streak-flame', {
      includeHiddenElements: true,
    });
    const stops = flame
      .queryAll((node) => node.type === 'Stop')
      .map((stop) => stop.props.stopColor);
    // The boards' flame runs light to dark in each theme, with a peach core.
    const expected = {
      light: ['#E98C6A', '#C8603F'],
      dark: ['#F2A882', '#D9714F'],
    }[appearance].map((color) => stopPaint(color).stopColor);
    expect(stops).toEqual(expected);
    const [outer, core] = paints('streak-flame', ['Path'], 'fill');
    expect(outer).toMatch(/^url\(#/);
    expect(core).toBe(theme.iconChip);
    expect(paints('settings-gear', ['Path', 'Circle'], 'stroke')).toEqual([
      foreground,
      foreground,
    ]);
  },
);

it('gives each mounted flame its own gradient id', async () => {
  const screen = await render(
    <>
      <OpenersHeader streak={1} onStreak={() => {}} />
      <OpenersHeader streak={2} onStreak={() => {}} />
    </>,
  );
  const ids = screen.container
    .queryAll((node) => node.type === 'LinearGradient')
    .map((node) => node.props.id as string);
  expect(ids).toHaveLength(2);
  expect(new Set(ids).size).toBe(2);
});
