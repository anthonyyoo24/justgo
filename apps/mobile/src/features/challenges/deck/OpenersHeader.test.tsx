import { fireEvent, render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { OpenersHeader } from './OpenersHeader';
import { AppearanceContext } from '../../../platform/appearance/appearance';
import { themes } from '../../../theme/palettes';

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
      backgroundColor: theme.chip,
      minHeight: 46,
    });
    expect(screen.getByRole('link', { name: 'Open Settings' })).toHaveStyle({
      backgroundColor: theme.openers.control,
      width: 46,
      height: 46,
    });
    // Anthony asked for every text and icon on the Openers page in white,
    // in both themes, over the boards' ink and cream.
    expect(theme.openers.foreground).toBe('#FFFFFF');
    expect(StyleSheet.flatten(screen.getByText('3').props.style).color).toBe(
      '#FFFFFF',
    );
    const paints = (testID: string, kinds: string[], key: 'fill' | 'stroke') =>
      screen
        .getByTestId(testID, { includeHiddenElements: true })
        .queryAll((node) => kinds.includes(node.type as string))
        .map((node) => node.props[key] as string);
    const [flame, core] = paints('streak-flame', ['Path'], 'fill');
    expect(flame).toBe('#FFFFFF');
    // The flame's core is cut out of the white flame in the chip's own fill.
    expect(core).toBe(theme.chip);
    expect(paints('settings-gear', ['Path', 'Circle'], 'stroke')).toEqual([
      '#FFFFFF',
      '#FFFFFF',
    ]);
  },
);
