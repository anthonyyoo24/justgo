import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import {
  act,
  renderRouter,
  screen,
  waitFor,
} from 'expo-router/testing-library';
import RootLayout, { unstable_settings } from '../app/_layout';
import AccessRoute from '../app/access';
import OpenersRoute from '../app/(tabs)/index';
import NotFoundRoute from '../app/+not-found';
import WelcomeRoute from '../app/welcome';

let mockSnapshot = {
  identity: {
    initialized: true,
    busy: false,
    account: { userId: 'synthetic-account' } as { userId: string } | null,
    collectionId: 'synthetic-account' as string | null,
    collectionKind: 'account' as 'guest' | 'account',
    deletionStatus: null as 'pending' | 'cleanup' | 'deleted' | null,
    needsWelcome: false,
  },
};
const mockListeners = new Set<() => void>();
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('./startup/AppStartup', () => ({
  AppStartup: ({ children }: { children: ReactNode }) => children,
  StartupSurface: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('./providers/AppProvider', () => {
  const React = require('react') as typeof import('react');
  function useSnapshot() {
    return React.useSyncExternalStore(
      (listener) => {
        mockListeners.add(listener);
        return () => mockListeners.delete(listener);
      },
      () => mockSnapshot,
      () => mockSnapshot,
    );
  }
  return {
    AppProvider: ({ children }: { children: ReactNode }) => children,
    useIdentity: () => useSnapshot().identity,
    useRuntime: () => ({ identity: {} }),
  };
});
// The real Welcome route, so its flag-on redirect runs, around a stub screen.
jest.mock('./identity/welcome/WelcomeScreen', () => {
  const { Text } = require('react-native') as typeof import('react-native');
  return { WelcomeScreen: () => <Text>Welcome ready</Text> };
});
jest.mock('./identity/welcome/WelcomeTransition', () => ({
  WelcomeTransition: ({ children }: { children: ReactNode }) => children,
  useWelcomeTransition: () => false,
}));
jest.mock('./saving/SavingFeedback', () => ({
  SavingFeedbackShell: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('../features/challenges/active/ChallengeActivityProvider', () => ({
  ChallengeActivityProvider: ({ children }: { children: ReactNode }) =>
    children,
  useChallengeActivity: () => ({ active: null }),
}));
jest.mock('../features/challenges/ChallengeScreen', () => {
  const { Text } = require('react-native') as typeof import('react-native');
  return { ChallengeScreen: () => <Text>Home ready</Text> };
});
jest.mock('../platform/motion/MotionPreferencesProvider', () => ({
  MotionPreferencesProvider: ({ children }: { children: ReactNode }) =>
    children,
}));
jest.mock('../platform/motion/motion', () => ({
  ...jest.requireActual<typeof import('../platform/motion/motion')>(
    '../platform/motion/motion',
  ),
  useReduceMotion: () => false,
}));
jest.mock('../platform/haptics/HapticsPreferencesProvider', () => ({
  HapticsPreferencesProvider: ({ children }: { children: ReactNode }) =>
    children,
}));

const routes = {
  // Without the `access` anchor, SDK 58 resolves a protected cold link to an
  // alphabetical supporting route instead of through hydration and admission.
  _layout: { default: RootLayout, unstable_settings },
  access: AccessRoute,
  acceptance: () => <Text>Acceptance ready</Text>,
  '(tabs)/_layout': () => <Stack screenOptions={{ animation: 'none' }} />,
  '(tabs)/index': OpenersRoute,
  '(tabs)/progress': () => <Text>Progress ready</Text>,
  '(challenge)/challenge': () => <Text>Challenge ready</Text>,
  '(challenge)/success': () => <Text>Success ready</Text>,
  '(challenge)/streak': () => <Text>Streak ready</Text>,
  '(challenge)/reflection': () => <Text>Reflection ready</Text>,
  'account/recover': () => <Text>Recover ready</Text>,
  'account/keys': () => <Text>Keys ready</Text>,
  'account/devices': () => <Text>Devices ready</Text>,
  'account/transfer': () => <Text>Transfer ready</Text>,
  'account/troubleshooting': () => <Text>Troubleshooting ready</Text>,
  'account/sign-in': () => <Text>Sign in ready</Text>,
  'auth/callback': () => <Text>Callback ready</Text>,
  settings: () => <Text>Settings ready</Text>,
  data: () => <Text>Data ready</Text>,
  recovery: () => <Text>Recovery ready</Text>,
  'delete-account': () => <Text>Deletion ready</Text>,
  welcome: WelcomeRoute,
  onboarding: () => <Text>Onboarding ready</Text>,
  preview: () => <Text>Preview ready</Text>,
  '+not-found': NotFoundRoute,
};

beforeEach(() => {
  mockSnapshot = {
    identity: {
      initialized: true,
      busy: false,
      account: { userId: 'synthetic-account' },
      collectionId: 'synthetic-account',
      collectionKind: 'account',
      deletionStatus: null,
      needsWelcome: false,
    },
  };
});

it('opens Home at the sole root URL with no access check', async () => {
  const navigation = await renderRouter(routes, { initialUrl: '/' });
  expect(await screen.findByText('Home ready')).toBeTruthy();
  expect(navigation.getPathname()).toBe('/');
});

it.each(['/', '/access'])(
  'keeps cold %s startup quiet while identity loads, then enters Home with no access check',
  async (initialUrl) => {
    mockSnapshot.identity = {
      ...mockSnapshot.identity,
      busy: true,
      account: null,
      collectionId: null,
    };
    const navigation = await renderRouter(routes, { initialUrl });
    expect(await screen.findByLabelText('Loading JustGO')).toBeTruthy();
    expect(navigation.getPathname()).toBe('/access');
    expect(screen.queryByText('Home ready')).toBeNull();
    await act(() => {
      mockSnapshot = {
        ...mockSnapshot,
        identity: {
          ...mockSnapshot.identity,
          busy: false,
          account: { userId: 'synthetic-account' },
          collectionId: 'synthetic-account',
        },
      };
      for (const listener of mockListeners) listener();
    });
    expect(await screen.findByText('Home ready')).toBeTruthy();
    expect(navigation.getPathname()).toBe('/');
    expect(screen.queryByLabelText('Loading JustGO')).toBeNull();
  },
);

it.each(['guest', 'account'] as const)(
  'keeps the %s local collection readable and Home open while signed out and offline',
  async (collectionKind) => {
    mockSnapshot.identity.account = null;
    mockSnapshot.identity.collectionKind = collectionKind;
    const navigation = await renderRouter(routes, { initialUrl: '/progress' });
    expect(await screen.findByText('Progress ready')).toBeTruthy();
    await act(() => router.push('/settings'));
    expect(await screen.findByText('Settings ready')).toBeTruthy();
    await act(() => router.push('/challenge'));
    // Route availability preserves existing local work. The actual challenge
    // screen independently requires an owner-local active start.
    expect(await screen.findByText('Challenge ready')).toBeTruthy();
    expect(navigation.getPathname()).toBe('/challenge');
    await act(() => router.push('/progress'));
    expect(await screen.findByText('Progress ready')).toBeTruthy();
    expect(navigation.getPathname()).toBe('/progress');
    await act(() => router.replace('/'));
    expect(await screen.findByText('Home ready')).toBeTruthy();
  },
);

it.each(['guest', 'account'] as const)(
  'preserves a cold %s history link while saved identity is loading offline',
  async (collectionKind) => {
    mockSnapshot.identity = {
      ...mockSnapshot.identity,
      initialized: false,
      account: null,
      collectionId: null,
      needsWelcome: true,
    };
    const navigation = await renderRouter(routes, { initialUrl: '/progress' });
    expect(screen.getByLabelText('Loading saved data')).toBeTruthy();
    expect(screen.queryByText('Welcome ready')).toBeNull();
    await act(() => {
      mockSnapshot = {
        ...mockSnapshot,
        identity: {
          ...mockSnapshot.identity,
          initialized: true,
          needsWelcome: false,
          collectionId: 'saved-local-collection',
          collectionKind,
        },
      };
      for (const listener of mockListeners) listener();
    });
    expect(await screen.findByText('Progress ready')).toBeTruthy();
    expect(navigation.getPathname()).toBe('/progress');
  },
);

it.each([
  ['/account/recover', 'Recover'],
  ['/account/keys', 'Keys'],
  ['/account/devices', 'Devices'],
  ['/account/transfer', 'Transfer'],
  ['/account/troubleshooting', 'Troubleshooting'],
  ['/settings', 'Settings'],
  ['/data', 'Data'],
  ['/progress', 'Progress'],
  ['/account/sign-in', 'Sign in'],
  ['/auth/callback', 'Callback'],
  ['/recovery', 'Recovery'],
  ['/delete-account', 'Deletion'],
] as const)('opens %s directly', async (initialUrl, title) => {
  const navigation = await renderRouter(routes, { initialUrl });
  expect(await screen.findByText(`${title} ready`)).toBeTruthy();
  expect(navigation.getPathname()).toBe(initialUrl);
});

it.each(['/challenge', '/success', '/streak', '/reflection'])(
  'preserves the grouped public URL %s',
  async (initialUrl) => {
    const navigation = await renderRouter(routes, { initialUrl });
    await waitFor(() => expect(navigation.getPathname()).toBe(initialUrl));
  },
);

it.each(['/account/toString', '/account/unknown', '/export-data'])(
  'sends the removed or unknown route %s to not found',
  async (initialUrl) => {
    await renderRouter(routes, { initialUrl });
    expect(
      await screen.findByRole('header', { name: 'Page not found' }),
    ).toBeTruthy();
  },
);

it.each([
  [true, 'Home ready', '/'],
  [false, 'Recovery ready', '/recovery'],
] as const)(
  'leaves an unknown URL through the startup route (account=%s)',
  async (hasAccount, destination, pathname) => {
    if (!hasAccount) {
      mockSnapshot.identity.account = null;
      mockSnapshot.identity.collectionId = null;
    }
    const navigation = await renderRouter(routes, {
      initialUrl: '/unknown-route',
    });
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Go home' }),
    );
    expect(await screen.findByText(destination)).toBeTruthy();
    expect(navigation.getPathname()).toBe(pathname);
  },
);

it('removes deleted-account screens from actual navigation history', async () => {
  const navigation = await renderRouter(routes, { initialUrl: '/' });
  await act(() => router.push('/settings'));
  expect(await screen.findByText('Settings ready')).toBeTruthy();
  await act(() => {
    mockSnapshot = {
      ...mockSnapshot,
      identity: {
        ...mockSnapshot.identity,
        account: null,
        deletionStatus: 'deleted',
      },
    };
    for (const listener of mockListeners) listener();
  });
  expect(await screen.findByText('Welcome ready')).toBeTruthy();
  expect(navigation.getPathname()).toBe('/welcome');
  expect(screen.queryByText('Settings ready')).toBeNull();
  expect(screen.queryByText('Home ready')).toBeNull();
  // SDK 58 seeds the public access anchor. Traversing it must never restore
  // the deleted account's history, and Welcome must consume the final entry.
  expect(router.canGoBack()).toBe(true);
  await act(() => router.back());
  expect(await screen.findByText('Welcome ready')).toBeTruthy();
  expect(navigation.getPathname()).toBe('/welcome');
  expect(router.canGoBack()).toBe(false);
  expect(screen.queryByText('Settings ready')).toBeNull();
  expect(screen.queryByText('Home ready')).toBeNull();
});

it.each([
  ['/', 'Home'],
  ['/challenge', 'Challenge'],
  ['/success', 'Success'],
  ['/streak', 'Streak'],
  ['/reflection', 'Reflection'],
  ['/progress', 'Progress'],
] as const)(
  'opens %s for a verified account without legal confirmation',
  async (initialUrl, title) => {
    const navigation = await renderRouter(routes, { initialUrl });
    expect(await screen.findByText(`${title} ready`)).toBeTruthy();
    expect(navigation.getPathname()).toBe(initialUrl);
    expect(screen.queryByText('Acceptance ready')).toBeNull();
  },
);

it.each([
  ['/settings', 'Settings'],
  ['/recovery', 'Recovery'],
  ['/account/recover', 'Recover'],
  ['/delete-account', 'Deletion'],
] as const)(
  'keeps %s reachable without legal confirmation',
  async (initialUrl, title) => {
    const navigation = await renderRouter(routes, { initialUrl });
    expect(await screen.findByText(`${title} ready`)).toBeTruthy();
    expect(navigation.getPathname()).toBe(initialUrl);
  },
);

it('routes a fresh installation to welcome without silently creating an account', async () => {
  mockSnapshot.identity.account = null;
  mockSnapshot.identity.needsWelcome = true;
  const navigation = await renderRouter(routes, { initialUrl: '/' });
  expect(await screen.findByText('Welcome ready')).toBeTruthy();
  expect(navigation.getPathname()).toBe('/welcome');
});

describe('with the onboarding flag', () => {
  const flag = process.env.EXPO_PUBLIC_ONBOARDING_ENABLED;
  afterEach(() => {
    if (flag === undefined) delete process.env.EXPO_PUBLIC_ONBOARDING_ENABLED;
    else process.env.EXPO_PUBLIC_ONBOARDING_ENABLED = flag;
  });

  it('routes a fresh installation to onboarding when the flag is on', async () => {
    process.env.EXPO_PUBLIC_ONBOARDING_ENABLED = 'true';
    mockSnapshot.identity.account = null;
    mockSnapshot.identity.needsWelcome = true;
    const navigation = await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByText('Onboarding ready')).toBeTruthy();
    expect(navigation.getPathname()).toBe('/onboarding');
  });

  it('keeps a fresh installation on Welcome when the flag is off', async () => {
    delete process.env.EXPO_PUBLIC_ONBOARDING_ENABLED;
    mockSnapshot.identity.account = null;
    mockSnapshot.identity.needsWelcome = true;
    const navigation = await renderRouter(routes, {
      initialUrl: '/onboarding',
    });
    expect(await screen.findByText('Welcome ready')).toBeTruthy();
    expect(navigation.getPathname()).toBe('/welcome');
  });

  it('keeps an admitted account out of onboarding with the flag on', async () => {
    process.env.EXPO_PUBLIC_ONBOARDING_ENABLED = 'true';
    const navigation = await renderRouter(routes, {
      initialUrl: '/onboarding',
    });
    expect(await screen.findByText('Home ready')).toBeTruthy();
    expect(navigation.getPathname()).toBe('/');
  });

  it('sends a deleted account to JG 4, not the old Welcome, with the flag on', async () => {
    process.env.EXPO_PUBLIC_ONBOARDING_ENABLED = 'true';
    mockSnapshot.identity.account = null;
    mockSnapshot.identity.deletionStatus = 'deleted';
    mockSnapshot.identity.needsWelcome = true;
    const navigation = await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByText('Onboarding ready')).toBeTruthy();
    expect(navigation.getPathname()).toBe('/onboarding');
    expect(navigation.getSearchParams()).toEqual({ step: 'welcome' });
  });

  it('sends a deleted legacy account to JG 4 with the flag on', async () => {
    process.env.EXPO_PUBLIC_ONBOARDING_ENABLED = 'true';
    mockSnapshot.identity.account = null;
    mockSnapshot.identity.deletionStatus = 'deleted';
    const navigation = await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByText('Onboarding ready')).toBeTruthy();
    expect(navigation.getSearchParams()).toEqual({ step: 'welcome' });
  });

  it("leaves the deleted account's screens for JG 4 with the flag on", async () => {
    process.env.EXPO_PUBLIC_ONBOARDING_ENABLED = 'true';
    const navigation = await renderRouter(routes, { initialUrl: '/' });
    await act(() => router.push('/settings'));
    expect(await screen.findByText('Settings ready')).toBeTruthy();
    await act(() => {
      mockSnapshot = {
        ...mockSnapshot,
        identity: {
          ...mockSnapshot.identity,
          account: null,
          deletionStatus: 'deleted',
          needsWelcome: true,
        },
      };
      for (const listener of mockListeners) listener();
    });
    expect(await screen.findByText('Onboarding ready')).toBeTruthy();
    expect(navigation.getPathname()).toBe('/onboarding');
    expect(navigation.getSearchParams()).toEqual({ step: 'welcome' });
    expect(screen.queryByText('Welcome ready')).toBeNull();
    expect(screen.queryByText('Settings ready')).toBeNull();
  });

  it('sends a typed Welcome link to onboarding with the flag on', async () => {
    process.env.EXPO_PUBLIC_ONBOARDING_ENABLED = 'true';
    mockSnapshot.identity.account = null;
    mockSnapshot.identity.needsWelcome = true;
    const navigation = await renderRouter(routes, { initialUrl: '/welcome' });
    expect(await screen.findByText('Onboarding ready')).toBeTruthy();
    expect(navigation.getPathname()).toBe('/onboarding');
    expect(screen.queryByText('Welcome ready')).toBeNull();
  });

  it("sends an account's typed Welcome link home with the flag on", async () => {
    process.env.EXPO_PUBLIC_ONBOARDING_ENABLED = 'true';
    const navigation = await renderRouter(routes, { initialUrl: '/welcome' });
    expect(await screen.findByText('Home ready')).toBeTruthy();
    expect(navigation.getPathname()).toBe('/');
    expect(screen.queryByText('Welcome ready')).toBeNull();
  });

  it('keeps a typed Welcome link on the old Welcome with the flag off', async () => {
    delete process.env.EXPO_PUBLIC_ONBOARDING_ENABLED;
    mockSnapshot.identity.account = null;
    mockSnapshot.identity.needsWelcome = true;
    const navigation = await renderRouter(routes, { initialUrl: '/welcome' });
    expect(await screen.findByText('Welcome ready')).toBeTruthy();
    expect(navigation.getPathname()).toBe('/welcome');
  });

  it('keeps a deleted account on the old Welcome with the flag off', async () => {
    delete process.env.EXPO_PUBLIC_ONBOARDING_ENABLED;
    mockSnapshot.identity.account = null;
    mockSnapshot.identity.deletionStatus = 'deleted';
    mockSnapshot.identity.needsWelcome = true;
    const navigation = await renderRouter(routes, {
      initialUrl: '/onboarding?step=welcome',
    });
    expect(await screen.findByText('Welcome ready')).toBeTruthy();
    expect(navigation.getPathname()).toBe('/welcome');
  });
});

it('keeps Welcome mounted after provider authentication while its handoff is pending', async () => {
  mockSnapshot.identity.account = null;
  mockSnapshot.identity.needsWelcome = true;
  const navigation = await renderRouter(routes, { initialUrl: '/welcome' });
  expect(await screen.findByText('Welcome ready')).toBeTruthy();
  await act(() => {
    mockSnapshot = {
      ...mockSnapshot,
      identity: {
        ...mockSnapshot.identity,
        account: { userId: 'authenticated-owner' },
        needsWelcome: false,
      },
    };
    for (const listener of mockListeners) listener();
  });
  expect(navigation.getPathname()).toBe('/welcome');
  expect(screen.getByText('Welcome ready')).toBeTruthy();
  expect(screen.queryByLabelText('Loading JustGO')).toBeNull();
});

it.each(['pending', 'cleanup'] as const)(
  'resumes %s deletion before opening the app',
  async (deletionStatus) => {
    mockSnapshot.identity.deletionStatus = deletionStatus;
    const navigation = await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByText('Deletion ready')).toBeTruthy();
    expect(navigation.getPathname()).toBe('/delete-account');
  },
);
