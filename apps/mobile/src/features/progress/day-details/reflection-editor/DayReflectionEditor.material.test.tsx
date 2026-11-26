import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { AppearanceContext } from '../../../../platform/appearance/appearance';
import { themes, type Appearance } from '../../../../theme/palettes';
import { DayReflectionPlaceholder } from './DayReflectionEditor';

jest.mock('../../../../platform/motion/motion', () => ({
  useReduceMotion: () => true,
}));

// Board D2E (navy) and D2EC (cream) draw the focused box as a 1.5 border with a
// 4pt ring outside it, and the Cancel pill with its own 1.5 border.
it.each([
  {
    appearance: 'dark',
    border: 'rgba(252, 225, 203, 0.7)',
    ring: 'rgba(252, 225, 203, 0.1)',
    cancel: 'rgba(249, 239, 232, 0.24)',
  },
  {
    appearance: 'light',
    border: '#C8603F',
    ring: 'rgba(200, 96, 63, 0.12)',
    cancel: '#E6D2C1',
  },
] as const)(
  'draws the $appearance reflection box and Cancel pill the way its board does',
  async ({ appearance, border, ring, cancel }) => {
    await render(
      <AppearanceContext.Provider
        value={{
          ...themes[appearance as Appearance],
          loading: false,
          saving: false,
          error: null,
          setAppearance: async () => {},
        }}
      >
        <DayReflectionPlaceholder adding />
      </AppearanceContext.Provider>,
    );
    const outer = screen.getByTestId('day-reflection-box');
    expect(StyleSheet.flatten(outer.props.style)).toMatchObject({
      borderWidth: 4,
      borderColor: ring,
    });
    const box = outer.children[0];
    if (typeof box !== 'object') throw new Error('The box has no frame');
    expect(StyleSheet.flatten(box.props.style)).toMatchObject({
      borderWidth: 1.5,
      borderColor: border,
    });
    const pill = screen.getByText('Cancel').parent!;
    expect(StyleSheet.flatten(pill.props.style)).toMatchObject({
      borderWidth: 1.5,
      borderColor: cancel,
    });
  },
);
