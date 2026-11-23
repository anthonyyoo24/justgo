import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { themes } from '../../../theme/palettes';
import { AppearanceContext } from '../../../platform/appearance/appearance';
import { WeekRow } from './WeekRow';
import type { WeekDay } from './week';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../test-support/svg'),
);

const day = (date: string, weekday: string, state: Partial<WeekDay>) => ({
  date,
  weekday,
  dayOfMonth: Number(date.slice(-2)),
  done: false,
  today: false,
  future: false,
  ...state,
});
const days = [
  day('2026-11-22', 'SUN', {}),
  day('2026-11-23', 'MON', { done: true }),
  day('2026-11-24', 'TUE', { today: true }),
  day('2026-11-25', 'WED', { future: true }),
];

it.each(['light', 'dark'] as const)(
  'draws the %s week rings with the board edges and today glow',
  async (appearance) => {
    const theme = themes[appearance].colors;
    const screen = await render(
      <AppearanceContext.Provider
        value={{
          ...themes[appearance],
          loading: false,
          saving: false,
          error: null,
          setAppearance: async () => {},
        }}
      >
        <WeekRow days={days} scale={1.2} />
      </AppearanceContext.Provider>,
    );
    const ring = (date: string) =>
      StyleSheet.flatten(screen.getByTestId(`week-ring-${date}`).props.style);
    // Boards A5 and A6: 2.5pt edges, 3pt for today, and a tan empty ring in cream.
    expect(ring('2026-11-22')).toMatchObject({
      borderWidth: 2.5,
      borderColor: theme.emptyRing,
      backgroundColor: 'transparent',
    });
    expect(ring('2026-11-25').borderColor).toBe(theme.emptyRing);
    expect(ring('2026-11-23')).toMatchObject({
      borderWidth: 2.5,
      borderColor: theme.ring,
      backgroundColor: theme.chip,
    });
    expect(ring('2026-11-24')).toMatchObject({
      borderWidth: 3,
      borderColor: theme.primary,
      boxShadow: `0px 0px 12px 1px ${theme.todayGlow}`,
    });
    expect(ring('2026-11-22').boxShadow).toBeUndefined();
    // The boards draw each ring 34pt across.
    expect(ring('2026-11-22').width).toBeCloseTo(34);
    expect(ring('2026-11-22').height).toBeCloseTo(34);
  },
);

it('sets the row 54px below the header and 35px above the tabs, as boards A5 and A6 do', async () => {
  const screen = await render(<WeekRow days={days} scale={1.2} />);
  // The header row's own gap of 12 brings the row to the board's 54px.
  const row = StyleSheet.flatten(
    screen.getByLabelText('This week').props.style,
  );
  expect(row.marginTop).toBeCloseTo(3);
  expect(row.marginBottom).toBeCloseTo(10.8);
});
