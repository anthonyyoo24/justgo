import { act, fireEvent, render } from '@testing-library/react-native';
import { Animated, StyleSheet } from 'react-native';
import { AppearanceContext } from '../../../platform/appearance/appearance';
import { colors as tokens } from '../../../theme/tokens';
import { themes } from '../../../theme/palettes';
import { VenueSheet } from './VenueSheet';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../test-support/svg'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 0, left: 0, right: 0 }),
}));
// Reduced motion closes the sheet without a timing, so onClose is immediate.
let mockReduceMotion = true;
jest.mock('../../../platform/motion/motion', () => ({
  useReduceMotion: () => mockReduceMotion,
}));
afterEach(() => {
  mockReduceMotion = true;
  jest.restoreAllMocks();
});

const venues = [
  'Streets',
  'Park',
  'Gym',
  'Cafe',
  'Bookstore',
  'Bars & Clubs',
  'Campus',
  'Transit',
];

it('asks where you are and offers the eight places', async () => {
  const screen = await render(
    <VenueSheet selected="cafe" onSelect={() => {}} onClose={() => {}} />,
  );
  expect(screen.getByText('Where are you?')).toBeTruthy();
  expect(
    screen.getByText('Pick a place and the openers change to fit it.'),
  ).toBeTruthy();
  expect(screen.getByLabelText('Place').props.accessibilityRole).toBe(
    'radiogroup',
  );
  expect(
    screen.getAllByRole('radio').map((radio) => radio.props.accessibilityLabel),
  ).toEqual(venues);
  expect(screen.getByRole('radio', { name: 'Cafe' })).toBeChecked();
});

// Anthony: a tap on a place saves it and closes the sheet at once.
it('saves the place and closes on one tap', async () => {
  const onSelect = jest.fn();
  const onClose = jest.fn();
  const screen = await render(
    <VenueSheet selected="cafe" onSelect={onSelect} onClose={onClose} />,
  );
  await fireEvent.press(screen.getByRole('radio', { name: 'Gym' }));
  await act(async () => {});
  expect(onSelect).toHaveBeenCalledWith('gym');
  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('closes without saving when the current place is tapped', async () => {
  const onSelect = jest.fn();
  const onClose = jest.fn();
  const screen = await render(
    <VenueSheet selected="cafe" onSelect={onSelect} onClose={onClose} />,
  );
  await fireEvent.press(screen.getByRole('radio', { name: 'Cafe' }));
  await act(async () => {});
  expect(onSelect).not.toHaveBeenCalled();
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('slides the sheet away with its normal close after a pick when motion is on', async () => {
  mockReduceMotion = false;
  const timing = jest.spyOn(Animated, 'timing').mockImplementation(
    (value, config) =>
      ({
        start: (done?: (result: { finished: boolean }) => void) => {
          (value as Animated.Value).setValue(config.toValue as number);
          done?.({ finished: true });
        },
        stop: jest.fn(),
        reset: jest.fn(),
      }) as unknown as Animated.CompositeAnimation,
  );
  const onSelect = jest.fn();
  const onClose = jest.fn();
  const screen = await render(
    <VenueSheet selected="cafe" onSelect={onSelect} onClose={onClose} />,
  );
  timing.mockClear();
  await fireEvent.press(screen.getByRole('radio', { name: 'Park' }));
  await act(async () => {});
  expect(onSelect).toHaveBeenCalledWith('park');
  expect(timing.mock.calls.map(([, config]) => config.duration)).toContain(220);
  expect(onClose).toHaveBeenCalledTimes(1);
});

// Anthony: in navy the sheet's title and every unpicked chip's text and icon
// are white, and the picked chip keeps its peach fill with ink text. Cream
// keeps the board's ink.
it.each([
  ['dark', '#FFFFFF'],
  ['light', tokens.ink],
] as const)(
  'paints the %s title and unpicked chips',
  async (appearance, text) => {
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
        <VenueSheet selected="cafe" onSelect={() => {}} onClose={() => {}} />
      </AppearanceContext.Provider>,
    );
    const style = (node: { props: { style?: unknown } }) =>
      StyleSheet.flatten(node.props.style as never);
    expect(style(screen.getByText('Where are you?')).color).toBe(text);
    const strokes = (radio: ReturnType<typeof screen.getByRole>) =>
      new Set(
        radio
          .queryAll((node) => typeof node.props.stroke === 'string')
          .map((node) => node.props.stroke as string),
      );
    for (const name of venues.filter((venue) => venue !== 'Cafe')) {
      expect(style(screen.getByText(name)).color).toBe(text);
      expect(strokes(screen.getByRole('radio', { name }))).toEqual(
        new Set([text]),
      );
    }
    expect(style(screen.getByText('Cafe')).color).toBe(
      theme.venueChip.selectedText,
    );
    expect(strokes(screen.getByRole('radio', { name: 'Cafe' }))).toEqual(
      new Set([theme.venueChip.selectedText]),
    );
    expect(
      style(screen.getByRole('radio', { name: 'Cafe' })).backgroundColor,
    ).toBe(theme.venueChip.selectedFill);
  },
);
