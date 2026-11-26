const mockFeedback = jest.fn();
jest.mock('../../platform/haptics/haptics', () => ({
  useHapticFeedback: () => mockFeedback,
}));

import { mount } from '../../../test-support/progress/screen';

import { fireEvent } from '@testing-library/react-native';

it('gives each month the arrows page to one selection tick', async () => {
  const screen = await mount();
  mockFeedback.mockClear();
  await fireEvent.press(screen.getByRole('button', { name: 'Previous month' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Previous month' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
  expect(mockFeedback.mock.calls).toEqual([
    ['selection'],
    ['selection'],
    ['selection'],
  ]);
});
