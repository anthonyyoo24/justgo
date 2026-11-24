import { act, fireEvent, render } from '@testing-library/react-native';
import { Dimensions } from 'react-native';
import { SheetPreview } from './SheetPreview';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../test-support/svg'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../platform/motion/motion', () => ({
  useReduceMotion: () => true,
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

it('opens the place and log sheets with presentation state only', async () => {
  const screen = await render(<SheetPreview />);
  expect(screen.queryByTestId('bottom-sheet')).toBeNull();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Open place sheet' }),
  );
  expect(screen.getByRole('radio', { name: 'Streets' })).toBeChecked();
  await fireEvent.press(screen.getByRole('radio', { name: 'Gym' }));
  expect(screen.getByRole('radio', { name: 'Gym' })).toBeChecked();
  await fireEvent.press(
    screen.getByTestId('bottom-sheet-scrim', { includeHiddenElements: true }),
  );
  expect(screen.queryByTestId('bottom-sheet')).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Open log sheet' }));
  expect(screen.getByRole('header', { name: 'Where?' })).toBeTruthy();
  expect(
    screen
      .getAllByRole('radio')
      .every((radio) => !radio.props.accessibilityState.checked),
  ).toBe(true);
});

it('opens a sheet straight from the preview link', async () => {
  const screen = await render(<SheetPreview state="log" />);
  expect(screen.getByRole('header', { name: 'Log an approach' })).toBeTruthy();
});
