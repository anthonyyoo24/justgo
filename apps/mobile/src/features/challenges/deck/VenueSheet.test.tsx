import { act, fireEvent, render } from '@testing-library/react-native';
import { Animated } from 'react-native';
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
];

it('asks where you are and offers the seven places', async () => {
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
