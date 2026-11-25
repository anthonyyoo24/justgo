jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../test-support/svg'),
);
import { act, fireEvent, render, within } from '@testing-library/react-native';
import RecoveryRoute from '../../../app/recovery';
import { ConfirmationModal } from '../../../components/modals/ConfirmationModal';

jest.mock('../../../components/modals/ConfirmationModal', () => {
  const actual = jest.requireActual<
    typeof import('../../../components/modals/ConfirmationModal')
  >('../../../components/modals/ConfirmationModal');
  return { ConfirmationModal: jest.fn(actual.ConfirmationModal) };
});
import { themes } from '../../../theme/palettes';

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  canGoBack: () => false,
};
const mockIdentity = {
  signIn: jest.fn(),
  signOut: jest.fn(),
  switchProvider: jest.fn(),
  retry: jest.fn(),
  deleteAccount: jest.fn(),
  getSnapshot: () => mockState,
  subscribe: (listener: () => void) => {
    mockIdentityListeners.add(listener);
    return () => mockIdentityListeners.delete(listener);
  },
};
const mockIdentityListeners = new Set<() => void>();
let mockState = {
  account: null as { userId: string; sessionId?: string } | null,
  collectionId: 'owner',
  provider: 'apple' as 'apple' | 'google' | null,
  linkedProviders: [] as ('apple' | 'google')[],
  initialized: true,
  busy: false,
  hasPending: false,
  message: null as string | null,
  collectionKind: 'guest' as 'guest' | 'account',
  deletionStatus: null as 'pending' | 'cleanup' | 'deleted' | null,
};
jest.mock('../welcome/welcome-artwork', () => ({
  preloadWelcomeArtwork: jest.fn().mockResolvedValue(true),
}));
jest.mock('../../providers/AppProvider', () => ({
  useIdentity: () => mockState,
  useRuntime: () => ({ identity: mockIdentity }),
}));
jest.mock('../../../platform/motion/motion', () => ({
  useReduceMotion: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => {
  const React = require('react') as typeof import('react');
  return {
    useRouter: () => mockRouter,
    useFocusEffect: (effect: () => () => void) =>
      React.useEffect(effect, [effect]),
    Link: ({ children }: { children: React.ReactNode }) => children,
  };
});
beforeEach(() => {
  jest.clearAllMocks();
  mockIdentity.deleteAccount.mockResolvedValue(undefined);
  mockIdentity.retry.mockResolvedValue(undefined);
  mockIdentity.signOut.mockImplementation(async () => {
    mockState.account = null;
    mockState.hasPending = false;
    return true;
  });
  mockState = {
    account: null,
    collectionId: 'owner',
    linkedProviders: [],
    provider: 'apple',
    initialized: true,
    busy: false,
    hasPending: false,
    message: null,
    collectionKind: 'guest',
    deletionStatus: null,
  };
});

// A tap on the scrim, outside the dialog card.
async function tapOutside(screen: Awaited<ReturnType<typeof render>>) {
  await fireEvent(
    screen.getByTestId('confirmation-scrim', { includeHiddenElements: true }),
    'responderRelease',
  );
}

it('shows two branded login switches while signed out without a separate guest or status section', async () => {
  mockState.collectionKind = 'account';
  mockState.linkedProviders = ['google']; // Retained metadata never implies a current login.
  const screen = await render(<RecoveryRoute />);
  // Board U1NT keeps the title for screen readers only.
  expect(screen.getByRole('header', { name: 'Account' })).toHaveStyle({
    position: 'absolute',
    width: 1,
    height: 1,
  });
  expect(screen.getByRole('header', { name: 'Login methods' })).toBeTruthy();
  for (const label of ['Apple', 'Google']) {
    expect(screen.getByRole('switch', { name: label })).toHaveProp(
      'accessibilityState',
      {
        checked: false,
        disabled: false,
        busy: false,
      },
    );
  }
  expect(
    ['Apple', 'Google'].map(
      (provider) =>
        screen
          .getByRole('switch', { name: provider })
          .queryAll((node) => node.type === 'Svg')[0]!.props.viewBox,
    ),
  ).toEqual(['0 0 24 24', '0 0 48 48']);
  // Boards U1 and U1C fill the Apple mark in ink on its peach chip; this row
  // is a setting, not a Sign in with Apple button.
  expect(
    screen
      .getByRole('switch', { name: 'Apple' })
      .queryAll((node) => node.type === 'Path')[0]!.props.fill,
  ).toBe('#102C49');
  // They draw it 18 x 21 and the Google mark 15 x 15.
  expect(
    (['Apple', 'Google'] as const).map((name) => {
      const { width, height } = screen
        .getByRole('switch', { name })
        .queryAll((node) => node.type === 'Svg')[0]!.props;
      return [width, height];
    }),
  ).toEqual([
    [18, 21],
    [15, 15],
  ]);
  for (const text of [
    'Signed in',
    'On this phone',
    'View guest data',
    'Link Apple',
    'Link Google',
    'Log out',
    'Delete account',
  ]) {
    expect(screen.queryByText(text)).toBeNull();
  }
  await fireEvent.press(screen.getByRole('switch', { name: 'Google' }));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/account/sign-in',
    params: { provider: 'google' },
  });
  expect(mockIdentity.signIn).not.toHaveBeenCalled();
  expect(mockIdentity.switchProvider).not.toHaveBeenCalled();
});

it.each(['apple', 'google'] as const)(
  'turns on only the active %s login even when both methods are linked, and opens the other provider sign-in to switch',
  async (provider) => {
    mockState.account = { userId: 'owner' };
    mockState.provider = provider;
    mockState.linkedProviders = ['apple', 'google'];
    const other = provider === 'apple' ? 'google' : 'apple';
    const label = provider === 'apple' ? 'Apple' : 'Google';
    const otherLabel = other === 'apple' ? 'Apple' : 'Google';
    const screen = await render(<RecoveryRoute />);
    expect(screen.getByRole('switch', { name: label })).toHaveProp(
      'accessibilityState',
      expect.objectContaining({ checked: true }),
    );
    expect(screen.getByRole('switch', { name: otherLabel })).toHaveProp(
      'accessibilityState',
      expect.objectContaining({ checked: false }),
    );
    expect(screen.getByText(`You’re signed in with ${label}.`)).toBeTruthy();
    expect(
      screen.queryByText(`You’re signed in with ${otherLabel}.`),
    ).toBeNull();
    // Board U1: the other method offers sign-in and a note says how to log out.
    expect(screen.getByText(`Sign in with ${otherLabel}.`)).toBeTruthy();
    expect(
      screen.getByText(
        `Turn off ${label} to log out on this phone. Your saved data stays here.`,
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull();
    await fireEvent.press(screen.getByRole('switch', { name: otherLabel }));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/account/sign-in',
      params: { provider: other, switchProvider: '1' },
    });
    // The sign-in screen links and switches after its disclosure.
    expect(mockIdentity.switchProvider).not.toHaveBeenCalled();
    expect(screen.getByRole('switch', { name: label })).toHaveProp(
      'accessibilityState',
      expect.objectContaining({ checked: true }),
    );
    await fireEvent.press(screen.getByRole('switch', { name: label }));
    const dialog = within(screen.getByLabelText('Log out?'));
    await fireEvent.press(dialog.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('switch', { name: label })).toHaveProp(
      'accessibilityState',
      expect.objectContaining({ checked: true }),
    );
    expect(mockIdentity.signOut).not.toHaveBeenCalled();
  },
);

it('opens logout in the shared modal, cancels without signing out and closes after success', async () => {
  mockState.account = { userId: 'owner', sessionId: 'session' };
  mockState.linkedProviders = ['apple'];
  const screen = await render(<RecoveryRoute />);
  expect(screen.getByRole('button', { name: 'Delete account' })).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Delete account' })).toBeNull();
  expect(screen.getByText('Delete account')).toHaveStyle({ color: '#B3261E' });
  await fireEvent.press(screen.getByRole('switch', { name: 'Apple' }));
  let dialog = within(screen.getByLabelText('Log out?'));
  expect(
    dialog.getByText(
      'Your saved data will stay on this phone. Account syncing will stop until you sign in again.',
    ),
  ).toBeTruthy();
  expect(screen.queryByText('Confirm log out')).toBeNull();
  expect(dialog.getByRole('button', { name: 'Log out' })).toHaveStyle({
    backgroundColor: themes.dark.colors.primary,
  });
  expect(mockIdentity.signOut).not.toHaveBeenCalled();
  await fireEvent.press(dialog.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByLabelText('Log out?')).toBeNull();
  expect(mockIdentity.signOut).not.toHaveBeenCalled();
  // A tap outside the dialog does the same as Cancel.
  await fireEvent.press(screen.getByRole('switch', { name: 'Apple' }));
  await tapOutside(screen);
  expect(screen.queryByLabelText('Log out?')).toBeNull();
  expect(mockIdentity.signOut).not.toHaveBeenCalled();
  expect(screen.getByRole('switch', { name: 'Apple' })).toHaveProp(
    'accessibilityState',
    expect.objectContaining({ checked: true }),
  );
  await fireEvent.press(screen.getByRole('switch', { name: 'Apple' }));
  dialog = within(screen.getByLabelText('Log out?'));
  await act(
    async () =>
      await fireEvent.press(dialog.getByRole('button', { name: 'Log out' })),
  );
  expect(mockIdentity.signOut).toHaveBeenCalledTimes(1);
  expect(screen.queryByLabelText('Log out?')).toBeNull();
  await screen.rerender(<RecoveryRoute />);
  for (const name of ['Apple', 'Google']) {
    expect(screen.getByRole('switch', { name })).toHaveProp(
      'accessibilityState',
      expect.objectContaining({ checked: false }),
    );
  }
});

it('holds the modal and disables repeated logout and cancellation while logout is in flight', async () => {
  mockState.account = { userId: 'owner', sessionId: 'session' };
  let finish = () => {};
  mockIdentity.signOut.mockImplementationOnce(() => {
    mockState.account = null;
    mockState.hasPending = true;
    return new Promise<boolean>((resolve) => {
      finish = () => {
        mockState.hasPending = false;
        resolve(true);
      };
    });
  });
  const screen = await render(<RecoveryRoute />);
  await fireEvent.press(screen.getByRole('switch', { name: 'Apple' }));
  const dialog = within(screen.getByLabelText('Log out?'));
  await fireEvent.press(dialog.getByRole('button', { name: 'Log out' }));
  await act(() => mockIdentityListeners.forEach((listener) => listener()));
  expect(dialog.getByRole('progressbar', { name: 'Logging out' })).toBeTruthy();
  expect(dialog.queryByText('Log out')).toBeNull();
  expect(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  await fireEvent.press(dialog.getByRole('button', { name: 'Log out' }));
  await fireEvent.press(dialog.getByRole('button', { name: 'Cancel' }));
  await tapOutside(screen);
  expect(screen.getByLabelText('Log out?')).toBeTruthy();
  expect(mockIdentity.signOut).toHaveBeenCalledTimes(1);
  await act(async () => finish());
  expect(screen.queryByLabelText('Log out?')).toBeNull();
});

it('keeps logout failure in the modal and retries after the local account is already fenced', async () => {
  mockState.account = { userId: 'owner', sessionId: 'session' };
  mockIdentity.signOut.mockImplementationOnce(async () => {
    mockState.account = null;
    mockState.hasPending = true;
    mockState.message = 'Couldn’t connect. Please try again.';
    return false;
  });
  const screen = await render(<RecoveryRoute />);
  await fireEvent.press(screen.getByRole('switch', { name: 'Apple' }));
  const dialog = within(screen.getByLabelText('Log out?'));
  await act(
    async () =>
      await fireEvent.press(dialog.getByRole('button', { name: 'Log out' })),
  );
  expect(dialog.getByRole('alert')).toHaveTextContent(
    'Couldn’t connect. Please try again.',
  );
  expect(screen.getAllByRole('alert')).toHaveLength(1);
  expect(dialog.getByRole('button', { name: 'Log out' })).toBeEnabled();
  await act(
    async () =>
      await fireEvent.press(dialog.getByRole('button', { name: 'Log out' })),
  );
  expect(mockIdentity.signOut).toHaveBeenCalledTimes(2);
  expect(screen.queryByLabelText('Log out?')).toBeNull();
});

it('does not mistake a cleared account for successful logout when saving the logout operation fails', async () => {
  mockState.account = { userId: 'owner', sessionId: 'session' };
  mockIdentity.signOut.mockImplementationOnce(async () => {
    mockState.account = null;
    mockState.hasPending = false;
    mockState.message = 'Account storage is unavailable.';
    return false;
  });
  const screen = await render(<RecoveryRoute />);
  await fireEvent.press(screen.getByRole('switch', { name: 'Apple' }));
  const dialog = within(screen.getByLabelText('Log out?'));
  await act(
    async () =>
      await fireEvent.press(dialog.getByRole('button', { name: 'Log out' })),
  );
  await act(() => mockIdentityListeners.forEach((listener) => listener()));
  expect(dialog.getByRole('alert')).toHaveTextContent(
    'Account storage is unavailable.',
  );
  expect(dialog.getByRole('button', { name: 'Log out' })).toBeEnabled();
});

it('recovers unexpected logout rejection without leaking exception details', async () => {
  mockState.account = { userId: 'owner', sessionId: 'session' };
  mockIdentity.signOut.mockRejectedValueOnce(new Error('private details'));
  const screen = await render(<RecoveryRoute />);
  await fireEvent.press(screen.getByRole('switch', { name: 'Apple' }));
  const dialog = within(screen.getByLabelText('Log out?'));
  await act(
    async () =>
      await fireEvent.press(dialog.getByRole('button', { name: 'Log out' })),
  );
  expect(dialog.getByRole('alert')).toHaveTextContent(
    'Couldn’t log out. Please try again.',
  );
  expect(screen.queryByText('private details')).toBeNull();
});

it.each(['owner', 'session'] as const)(
  'closes stale logout confirmation after an account %s change',
  async (change) => {
    mockState.account = { userId: 'owner', sessionId: 'session' };
    const screen = await render(<RecoveryRoute />);
    await fireEvent.press(screen.getByRole('switch', { name: 'Apple' }));
    const staleConfirm =
      jest.mocked(ConfirmationModal).mock.lastCall![0].onConfirm;
    mockState.account =
      change === 'owner'
        ? { userId: 'other-owner', sessionId: 'other-session' }
        : { userId: 'owner', sessionId: 'other-session' };
    await act(() => mockIdentityListeners.forEach((listener) => listener()));
    expect(screen.queryByLabelText('Log out?')).toBeNull();
    await act(staleConfirm);
    expect(mockIdentity.signOut).not.toHaveBeenCalled();
  },
);

it('disables operations while busy and keeps provider failure feedback contextual', async () => {
  mockState.account = { userId: 'owner' };
  mockState.linkedProviders = ['apple'];
  mockState.busy = true;
  const screen = await render(<RecoveryRoute />);
  await fireEvent.press(screen.getByRole('switch', { name: 'Google' }));
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Delete account' })).toBeDisabled();
  mockState.busy = false;
  mockState.message =
    'Couldn’t finish connecting. Please try again. Your saved data was kept.';
  mockState.hasPending = true;
  await screen.rerender(<RecoveryRoute />);
  expect(screen.getByRole('alert')).toHaveTextContent(mockState.message);
  expect(screen.queryByRole('button', { name: 'Retry connection' })).toBeNull();
});

it.each(['guest', 'account'] as const)(
  'keeps failed sign-in feedback off the signed-out Account page for a %s collection',
  async (collectionKind) => {
    mockState.collectionKind = collectionKind;
    mockState.hasPending = true;
    mockState.message =
      'Sign-in isn’t configured in this build yet. You can continue on this phone.';
    const screen = await render(<RecoveryRoute />);
    expect(screen.queryByText(mockState.message)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Retry connection' }),
    ).toBeNull();
    for (const provider of ['apple', 'google'] as const) {
      await fireEvent.press(
        screen.getByRole('switch', {
          name: provider === 'apple' ? 'Apple' : 'Google',
        }),
      );
      expect(mockRouter.push).toHaveBeenLastCalledWith({
        pathname: '/account/sign-in',
        params: { provider },
      });
    }
    expect(mockIdentity.retry).not.toHaveBeenCalled();
  },
);

it('opens account deletion directly in the shared modal and cancels without navigating or deleting', async () => {
  mockState.account = { userId: 'owner' };
  const screen = await render(<RecoveryRoute />);
  expect(screen.queryByLabelText('Delete your account?')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
  const dialog = within(screen.getByLabelText('Delete your account?'));
  expect(
    dialog.getByText(/does not cancel an App Store subscription/),
  ).toBeTruthy();
  expect(screen.queryByText('Continue to deletion')).toBeNull();
  expect(mockIdentity.deleteAccount).not.toHaveBeenCalled();
  expect(mockRouter.push).not.toHaveBeenCalled();
  await fireEvent.press(dialog.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByLabelText('Delete your account?')).toBeNull();
  expect(screen.getByRole('button', { name: 'Delete account' })).toBeEnabled();
  expect(mockIdentity.deleteAccount).not.toHaveBeenCalled();
  // A tap outside the dialog does the same as Cancel.
  await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
  await tapOutside(screen);
  expect(screen.queryByLabelText('Delete your account?')).toBeNull();
  expect(screen.getByRole('button', { name: 'Delete account' })).toBeEnabled();
  expect(mockIdentity.deleteAccount).not.toHaveBeenCalled();
  expect(mockRouter.push).not.toHaveBeenCalled();
});

it('keeps the Delete dialog open on a tap outside while deletion is in flight', async () => {
  mockState.account = { userId: 'owner' };
  let finish = () => {};
  mockIdentity.deleteAccount.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const screen = await render(<RecoveryRoute />);
  await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
  const dialog = within(screen.getByLabelText('Delete your account?'));
  await fireEvent.press(dialog.getByRole('button', { name: 'Delete' }));
  await tapOutside(screen);
  expect(screen.getByLabelText('Delete your account?')).toBeTruthy();
  expect(mockIdentity.deleteAccount).toHaveBeenCalledTimes(1);
  await act(async () => finish());
});

it('confirms deletion from Account and keeps a failure inside its modal', async () => {
  mockState.account = { userId: 'owner' };
  const message = 'Couldn’t finish deleting your account. Please try again.';
  mockIdentity.deleteAccount.mockImplementationOnce(async () => {
    mockState.message = message;
  });
  const screen = await render(<RecoveryRoute />);
  await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
  const dialog = within(screen.getByLabelText('Delete your account?'));
  await act(
    async () =>
      await fireEvent.press(dialog.getByRole('button', { name: 'Delete' })),
  );
  expect(mockIdentity.deleteAccount).toHaveBeenCalledTimes(1);
  expect(dialog.getByRole('alert')).toHaveTextContent(message);
  expect(screen.getAllByRole('alert')).toHaveLength(1);
  expect(mockRouter.push).not.toHaveBeenCalled();
});

it('keeps a pending deletion available after the authenticated account is cleared', async () => {
  mockState.deletionStatus = 'cleanup';
  mockState.hasPending = true;
  mockState.message = 'Secure storage is unavailable.';
  const screen = await render(<RecoveryRoute />);
  let dialog = within(screen.getByLabelText('Delete your account?'));
  expect(
    dialog.getByText(/Finish clearing this phone’s account data/),
  ).toBeTruthy();
  await fireEvent.press(dialog.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByLabelText('Delete your account?')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Retry connection' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull();
  expect(screen.getByRole('switch', { name: 'Apple' })).toBeDisabled();
  // A tap outside leaves the unfinished deletion just as Cancel did.
  await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
  await tapOutside(screen);
  expect(screen.queryByLabelText('Delete your account?')).toBeNull();
  expect(mockIdentity.retry).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
  dialog = within(screen.getByLabelText('Delete your account?'));
  await act(
    async () =>
      await fireEvent.press(dialog.getByRole('button', { name: 'Delete' })),
  );
  expect(mockIdentity.retry).toHaveBeenCalledTimes(1);
  expect(mockIdentity.deleteAccount).not.toHaveBeenCalled();
});

it('closes a confirmation when the selected account changes', async () => {
  mockState.account = { userId: 'owner' };
  const screen = await render(<RecoveryRoute />);
  await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
  mockState.account = { userId: 'other-owner' };
  await act(() => mockIdentityListeners.forEach((listener) => listener()));
  await screen.rerender(<RecoveryRoute />);
  expect(screen.queryByLabelText('Delete your account?')).toBeNull();
  expect(mockIdentity.deleteAccount).not.toHaveBeenCalled();
});

it('keeps the active switch on and explains a provider that already has its own account', async () => {
  mockState.account = { userId: 'owner', sessionId: 'session' };
  mockState.provider = 'apple';
  mockState.linkedProviders = ['apple'];
  mockState.message =
    'That Google account already has its own JustGO account, so it can’t be added to this one.';
  const screen = await render(<RecoveryRoute />);
  expect(screen.getByRole('alert')).toHaveTextContent(mockState.message);
  expect(screen.getByRole('switch', { name: 'Apple' })).toHaveProp(
    'accessibilityState',
    expect.objectContaining({ checked: true }),
  );
  expect(screen.getByRole('switch', { name: 'Google' })).toHaveProp(
    'accessibilityState',
    expect.objectContaining({ checked: false }),
  );
  expect(screen.getByText('You’re signed in with Apple.')).toBeTruthy();
});
