import { Linking } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { TrialExplainerScreen } from './TrialExplainerScreen';

jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('../../platform/toast/Toast', () => ({
  showMessageToast: jest.fn(),
}));

const terms = 'https://legal.example.test/terms';
const privacy = 'https://legal.example.test/privacy';
const originalTerms = process.env.EXPO_PUBLIC_TERMS_URL;
const originalPrivacy = process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL;

beforeEach(() => {
  process.env.EXPO_PUBLIC_TERMS_URL = terms;
  process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL = privacy;
});
afterEach(() => {
  if (originalTerms === undefined) delete process.env.EXPO_PUBLIC_TERMS_URL;
  else process.env.EXPO_PUBLIC_TERMS_URL = originalTerms;
  if (originalPrivacy === undefined)
    delete process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL;
  else process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL = originalPrivacy;
  jest.restoreAllMocks();
});

async function renderScreen() {
  const onStart = jest.fn();
  const onRestore = jest.fn();
  await render(
    <TrialExplainerScreen
      onStart={onStart}
      onRestore={onRestore}
      now={() => new Date(2026, 10, 27, 9, 30).getTime()}
    />,
  );
  return { onStart, onRestore };
}

it('explains the trial from today to the billing date', async () => {
  await renderScreen();
  expect(
    screen.getByRole('header', { name: 'How your\nfree trial works' }),
  ).toBeTruthy();
  expect(
    screen.getByLabelText(
      'Today. Unlock unlimited access to all the app’s features.',
    ),
  ).toBeTruthy();
  expect(
    screen.getByLabelText(
      'In 5 days · Reminder. We’ll send you a reminder that your trial is ending soon.',
    ),
  ).toBeTruthy();
  expect(
    screen.getByLabelText(
      'In 7 days · Billing starts. You’ll be charged on Dec 4, 2026 unless you cancel anytime before.',
    ),
  ).toBeTruthy();
  expect(screen.getByText('No payment due now')).toBeTruthy();
});

it('starts the trial and restores through its callbacks', async () => {
  const { onStart, onRestore } = await renderScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Try for $0.00' }));
  expect(onStart).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Restore' }));
  expect(onRestore).toHaveBeenCalledTimes(1);
});

it('opens the Terms and the Privacy Policy', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue();
  await renderScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Terms' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Privacy Policy' }));
  expect(openURL.mock.calls).toEqual([[terms], [privacy]]);
});
