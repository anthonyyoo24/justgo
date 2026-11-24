import { act, fireEvent, render } from '@testing-library/react-native';
import { VenueSheet } from './VenueSheet';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../test-support/svg'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 0, left: 0, right: 0 }),
}));
// Reduced motion closes the sheet without a timing, so onClose is immediate.
jest.mock('../../../platform/motion/motion', () => ({
  useReduceMotion: () => true,
}));

const venues = ['Streets', 'Park', 'Gym', 'Cafe', 'Bookstore', 'Bars & Clubs'];

it('asks where you are and offers the six places', async () => {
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
