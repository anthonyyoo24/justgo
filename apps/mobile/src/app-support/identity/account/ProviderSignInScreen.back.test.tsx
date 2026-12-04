import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { ProviderSignInScreen } from './ProviderSignInScreen';

let mockNeedsWelcome = true;
jest.mock('../../providers/AppProvider', () => ({
  useRuntime: () => ({ identity: { signIn: jest.fn() } }),
  useIdentity: () => ({
    initialized: true,
    busy: false,
    account: null,
    needsWelcome: mockNeedsWelcome,
    directSignInFailure: false,
  }),
}));
jest.mock('./useProviderSignIn', () => ({
  useProviderSignIn: () => ({
    destination: null,
    error: '',
    reference: null,
    busyProvider: null,
    retryHandoff: false,
    signIn: jest.fn(),
  }),
}));
jest.mock('../../acceptance/useAcceptanceLinks', () => ({
  useAcceptanceLinks: () => ({
    linkError: '',
    clearLinkError: jest.fn(),
    onOpenTerms: jest.fn(),
    onOpenPrivacy: jest.fn(),
  }),
}));
jest.mock('../auth/ProviderButtons', () => ({ ProviderButtons: () => null }));
// The page's Back uses this href when the stack has nothing to pop, such as a
// cold sign-in link. Show it so each case can read where Back goes.
jest.mock('../../../components/settings/SettingsPage', () => {
  const { Text, View } =
    require('react-native') as typeof import('react-native');
  return {
    SettingsPage: ({
      backHref,
      children,
    }: {
      backHref: string;
      children: ReactNode;
    }) => (
      <View>
        <Text>{`Back: ${backHref}`}</Text>
        {children}
      </View>
    ),
  };
});
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  Redirect: () => null,
}));

const flag = process.env.EXPO_PUBLIC_ONBOARDING_ENABLED;
beforeEach(() => {
  mockNeedsWelcome = true;
});
afterEach(() => {
  if (flag === undefined) delete process.env.EXPO_PUBLIC_ONBOARDING_ENABLED;
  else process.env.EXPO_PUBLIC_ONBOARDING_ENABLED = flag;
});

it('goes back to the old Welcome before an owner exists with onboarding off', async () => {
  delete process.env.EXPO_PUBLIC_ONBOARDING_ENABLED;
  await render(<ProviderSignInScreen />);
  expect(screen.getByText('Back: /welcome')).toBeTruthy();
});

it('goes back to JG 4 before an owner exists with onboarding on', async () => {
  process.env.EXPO_PUBLIC_ONBOARDING_ENABLED = 'true';
  await render(<ProviderSignInScreen />);
  expect(screen.getByText('Back: /onboarding?step=welcome')).toBeTruthy();
});

it.each([undefined, 'true'])(
  'goes back to recovery for an existing owner (flag %s)',
  async (value) => {
    if (value === undefined) delete process.env.EXPO_PUBLIC_ONBOARDING_ENABLED;
    else process.env.EXPO_PUBLIC_ONBOARDING_ENABLED = value;
    mockNeedsWelcome = false;
    await render(<ProviderSignInScreen />);
    expect(screen.getByText('Back: /recovery')).toBeTruthy();
  },
);
