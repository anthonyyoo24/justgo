import { act, fireEvent, render } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';
import { VenueChips } from './VenueChips';
import { AppearanceContext } from '../../platform/appearance/appearance';
import { themes, type Appearance } from '../../theme/palettes';
import { fontFamilies } from '../../theme/tokens';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../test-support/svg'),
);
const mockFeedback = jest.fn();
jest.mock('../../platform/haptics/haptics', () => ({
  useHapticFeedback: () => mockFeedback,
}));

const originalWindow = Dimensions.get('window');
beforeEach(async () => {
  await act(() =>
    Dimensions.set({ window: { ...originalWindow, fontScale: 1 } }),
  );
});
afterEach(
  async () => await act(() => Dimensions.set({ window: originalWindow })),
);

const style = (node: { props: { style?: unknown } }) =>
  StyleSheet.flatten(node.props.style as never) ?? {};

function draw(
  appearance: Appearance,
  props: Partial<Parameters<typeof VenueChips>[0]> = {},
) {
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
      <VenueChips
        label="Place"
        selected="streets"
        onSelect={() => {}}
        {...props}
      />
    </AppearanceContext.Provider>,
  );
}

// Boards W1S1L-VP2 (navy) and W1S1L-VP2C (cream).
it.each([
  {
    appearance: 'dark',
    idle: ['rgba(249, 239, 232, 0.06)', 'rgba(249, 239, 232, 0.18)', '#F9EFE8'],
    picked: ['#FCE1CB', '#FCE1CB', '#102C49'],
  },
  {
    appearance: 'light',
    idle: ['#FFFCF8', '#E0D2C5', '#102C49'],
    picked: ['#142F46', '#142F46', '#F9EFE8'],
  },
] as const)(
  'draws the $appearance place chips as one radio group',
  async ({ appearance, idle, picked }) => {
    const screen = await draw(appearance);
    expect(screen.getByLabelText('Place')).toHaveProp(
      'accessibilityRole',
      'radiogroup',
    );
    const radios = screen.getAllByRole('radio');
    expect(radios.map((radio) => radio.props.accessibilityLabel)).toEqual([
      'Streets',
      'Park',
      'Gym',
      'Cafe',
      'Bookstore',
      'Bars & Clubs',
      'Campus',
      'Transit',
    ]);
    const streets = screen.getByRole('radio', { name: 'Streets' });
    const park = screen.getByRole('radio', { name: 'Park' });
    expect(streets).toBeChecked();
    expect(park).not.toBeChecked();
    expect(style(streets)).toMatchObject({
      minHeight: 42,
      paddingLeft: 13,
      paddingRight: 16,
      gap: 8,
      borderRadius: 999,
      borderWidth: 1.5,
      backgroundColor: picked[0],
      borderColor: picked[1],
    });
    expect(style(park)).toMatchObject({
      backgroundColor: idle[0],
      borderColor: idle[1],
    });
    expect(screen.getByText('Streets')).toHaveStyle({
      color: picked[2],
      fontFamily: fontFamilies.bold,
      fontSize: 14.5,
    });
    expect(screen.getByText('Park')).toHaveStyle({
      color: idle[2],
      fontFamily: fontFamilies.semibold,
    });
    const icon = streets.queryAll((node) => node.type === 'Svg')[0]!;
    expect(icon.props).toMatchObject({ width: 18, height: 18 });
    expect(
      streets.queryAll((node) => node.type === 'Path')[0]!.props,
    ).toMatchObject({ stroke: picked[2], strokeWidth: 1.9 });
    expect(style(screen.getByLabelText('Place'))).toMatchObject({
      gap: 10,
      justifyContent: 'center',
      flexWrap: 'wrap',
    });
  },
);

it('draws the log sheet chips smaller, left-aligned and with none checked', async () => {
  const screen = await draw('dark', {
    label: 'Where?',
    selected: null,
    size: 'small',
  });
  expect(style(screen.getByLabelText('Where?'))).toMatchObject({
    gap: 8,
    justifyContent: 'flex-start',
  });
  expect(
    screen
      .getAllByRole('radio')
      .map((radio) => radio.props.accessibilityState.checked),
  ).toEqual(Array(8).fill(false));
  const cafe = screen.getByRole('radio', { name: 'Cafe' });
  expect(style(cafe)).toMatchObject({
    minHeight: 38,
    paddingLeft: 12,
    paddingRight: 14,
    gap: 7,
  });
  expect(screen.getByText('Cafe')).toHaveStyle({ fontSize: 13.5 });
  expect(cafe.queryAll((node) => node.type === 'Svg')[0]!.props).toMatchObject({
    width: 17,
  });
});

it('reports the chosen place', async () => {
  const onSelect = jest.fn();
  const screen = await draw('light', { onSelect });
  await fireEvent.press(screen.getByRole('radio', { name: 'Bars & Clubs' }));
  expect(onSelect).toHaveBeenCalledWith('bars');
});
it('ticks for a changed place and stays quiet for the picked one', async () => {
  mockFeedback.mockClear();
  const onSelect = jest.fn();
  const screen = await draw('light', { onSelect, selected: 'bars' });
  await fireEvent.press(screen.getByRole('radio', { name: 'Bars & Clubs' }));
  expect(mockFeedback).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('radio', { name: 'Gym' }));
  expect(mockFeedback.mock.calls).toEqual([['selection']]);
  expect(onSelect).toHaveBeenLastCalledWith('gym');
});
