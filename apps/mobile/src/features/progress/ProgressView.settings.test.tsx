import { fireEvent, render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { AppearanceContext } from '../../platform/appearance/appearance';
import { themes, type Appearance } from '../../theme/palettes';
import { callbacks, month } from '../../../test-support/progress/view';
import { ProgressView } from './ProgressView';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../test-support/svg'),
);
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  Link: ({ children, href }: { children: ReactElement; href: string }) =>
    require('react').cloneElement(children, {
      onPress: () => mockNavigate(href),
    }),
}));
jest.mock('../../platform/motion/motion', () => ({
  useReduceMotion: () => true,
}));
jest.mock('./day-details/entries/useEntryMotion', () =>
  jest.requireActual('./day-details/entries/useEntryMotion.ts'),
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

// The Openers page (W1S1LF, W1S1LFC) draws these values, and Progress keeps
// the same gear so switching tabs never moves, resizes or restyles it.
const openersGear = {
  light: 'rgba(16, 44, 73, 0.07)',
  dark: 'rgba(249, 239, 232, 0.10)',
};

it.each(['light', 'dark'] as const)(
  'puts the Openers Settings gear top-right in the %s theme',
  async (appearance) => {
    mockNavigate.mockClear();
    const theme = themes[appearance].colors;
    const screen = await render(
      inTheme(
        appearance,
        <ProgressView
          month="2026-09"
          data={month}
          selectedDate={null}
          {...callbacks()}
        />,
      ),
    );
    // 8 below the status bar and 20 from the right edge, as on Openers.
    expect(screen.getByTestId('progress-settings')).toHaveStyle({
      position: 'absolute',
      top: 8,
      right: 20,
    });
    const link = screen.getByRole('link', { name: 'Open Settings' });
    expect(link).toHaveStyle({
      width: 46,
      height: 46,
      borderRadius: 23,
      backgroundColor: openersGear[appearance],
    });
    const gear = screen.getByTestId('settings-gear', {
      includeHiddenElements: true,
    });
    expect(gear.props.width).toBe(22);
    expect(gear.props.height).toBe(22);
    const strokes = gear
      .queryAll((node) => node.type === 'Path' || node.type === 'Circle')
      .map((node) => StyleSheet.flatten(node.props) as Record<string, unknown>)
      .map(({ stroke, strokeWidth }) => ({ stroke, strokeWidth }));
    expect(strokes).toEqual([
      { stroke: theme.text, strokeWidth: 1.8 },
      { stroke: theme.text, strokeWidth: 1.8 },
    ]);
    await fireEvent.press(link);
    expect(mockNavigate).toHaveBeenCalledWith('/settings');
  },
);
