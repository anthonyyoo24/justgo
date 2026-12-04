import { fireEvent, render, screen } from '@testing-library/react-native';
import { WelcomeProScreen } from './WelcomeProScreen';

jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('../../platform/toast/Toast', () => ({
  showMessageToast: jest.fn(),
}));

it('welcomes the person to PRO and lists what the trial unlocked', async () => {
  await render(<WelcomeProScreen onContinue={jest.fn()} />);
  expect(
    screen.getByRole('header', { name: 'Welcome to JustGO PRO!' }),
  ).toBeTruthy();
  expect(screen.getByRole('image', { name: 'PRO' })).toBeTruthy();
  expect(
    screen.getByText(
      'Your free trial just started. Here’s everything you unlocked.',
    ),
  ).toBeTruthy();
  for (const feature of [
    'Daily challenges',
    'Reviewing your approaches',
    'Progress tracking',
  ])
    expect(screen.getByLabelText(`${feature}, unlocked`)).toBeTruthy();
});

it('keeps the page dots out of the accessibility tree', async () => {
  await render(<WelcomeProScreen onContinue={jest.fn()} />);
  expect(screen.queryByTestId('welcome-pro-dots')).toBeNull();
  expect(
    screen.getByTestId('welcome-pro-dots', { includeHiddenElements: true }),
  ).toBeTruthy();
});

it('continues through its callback', async () => {
  const onContinue = jest.fn();
  await render(<WelcomeProScreen onContinue={onContinue} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(onContinue).toHaveBeenCalledTimes(1);
});
