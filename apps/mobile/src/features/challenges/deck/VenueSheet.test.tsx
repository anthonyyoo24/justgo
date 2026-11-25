import { act, fireEvent, render } from '@testing-library/react-native';
import { useState } from 'react';
import type { Venue } from '@justgo/contracts';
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

it('saves a new place and stays open on it, so the person closes the sheet', async () => {
  const onSelect = jest.fn();
  const onClose = jest.fn();
  function Owner() {
    const [selected, setSelected] = useState<Venue>('cafe');
    return (
      <VenueSheet
        selected={selected}
        onSelect={(venue) => {
          onSelect(venue);
          setSelected(venue);
        }}
        onClose={onClose}
      />
    );
  }
  const screen = await render(<Owner />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Gym' }));
  await act(async () => {});
  expect(onSelect).toHaveBeenCalledWith('gym');
  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByTestId('venue-sheet')).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Gym' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Cafe' })).not.toBeChecked();

  await fireEvent.press(screen.getByRole('radio', { name: 'Park' }));
  expect(onSelect).toHaveBeenLastCalledWith('park');
  expect(screen.getByRole('radio', { name: 'Park' })).toBeChecked();

  await fireEvent.press(
    screen.getByTestId('venue-sheet-scrim', { includeHiddenElements: true }),
  );
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onSelect).toHaveBeenCalledTimes(2);
});

it('neither saves nor closes when the current place is tapped', async () => {
  const onSelect = jest.fn();
  const onClose = jest.fn();
  const screen = await render(
    <VenueSheet selected="cafe" onSelect={onSelect} onClose={onClose} />,
  );
  await fireEvent.press(screen.getByRole('radio', { name: 'Cafe' }));
  await act(async () => {});
  expect(onSelect).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
});
