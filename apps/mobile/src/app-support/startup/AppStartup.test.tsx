import { act, fireEvent, render } from '@testing-library/react-native';
import { Platform, Text } from 'react-native';
import { AppStartup, StartupSurface } from './AppStartup';
import { hideNativeSplash } from './native-splash';

type Identity = {
  initialized: boolean;
  needsWelcome: boolean;
  deletionStatus: 'pending' | 'cleanup' | 'deleted' | null;
  account: { userId: string } | null;
  collectionId: string | null;
};
let mockIdentity: Identity;
let mockJournal: {
  repository: { accountId: string } | null;
  state: { ready: boolean; hydrationError: string | null } | null;
};
jest.mock('../providers/AppProvider', () => ({
  useIdentity: () => mockIdentity,
  useActivityState: () => mockJournal,
}));
let mockMotionLoading = false;
jest.mock('../../platform/motion/motion', () => ({
  useMotionPreferences: () => ({ loading: mockMotionLoading }),
}));
jest.mock('../../platform/haptics/haptics', () => ({
  useHapticFeedback: () => () => {},
  useHapticPreferences: () => ({ loading: false }),
}));
jest.mock('./native-splash', () => ({ hideNativeSplash: jest.fn() }));
// The loop itself is covered beside AppLoadingScreen. Here a host element
// exposes when startup asks it to finish and lets a test end its cycle.
jest.mock('../loading/AppLoadingScreen', () => {
  const { createElement } = require('react');
  return {
    AppLoadingScreen: (props: object) =>
      createElement('PenLoop', { testID: 'pen-loop', ...props }),
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  mockMotionLoading = false;
  jest.replaceProperty(Platform, 'OS', 'ios');
  mockIdentity = {
    initialized: true,
    needsWelcome: false,
    deletionStatus: null,
    account: null,
    collectionId: 'synthetic-guest',
  };
  mockJournal = {
    repository: { accountId: 'previous-owner' },
    state: { ready: true, hydrationError: null },
  };
});
afterEach(() => jest.restoreAllMocks());

const loop = (screen: Awaited<ReturnType<typeof render>>) =>
  screen.getByTestId('pen-loop').props as {
    finishing: boolean;
    onFinished: () => void;
  };

it('waits for the selected guest collection instead of accepting an older owner’s hydrated journal', async () => {
  const content = () => (
    <AppStartup>
      <Text>Guest content</Text>
    </AppStartup>
  );
  const screen = await render(content());
  await fireEvent(screen.getByTestId('native-startup-surface'), 'layout');
  // Preferences are loaded, so the looping mark replaces the native splash
  // once it is on screen, and it keeps looping.
  expect(hideNativeSplash).not.toHaveBeenCalled();
  await fireEvent(screen.getByTestId('startup-loading'), 'layout');
  expect(hideNativeSplash).toHaveBeenCalledTimes(1);
  expect(loop(screen).finishing).toBe(false);
  mockJournal = {
    repository: { accountId: 'synthetic-guest' },
    state: { ready: false, hydrationError: null },
  };
  await screen.rerender(content());
  expect(loop(screen).finishing).toBe(false);
  mockJournal.state!.ready = true;
  await screen.rerender(content());
  // Ready: the loop finishes its cycle before it uncovers the app.
  expect(loop(screen).finishing).toBe(true);
  expect(screen.getByTestId('startup-loading')).toBeTruthy();
  await act(() => loop(screen).onFinished());
  expect(screen.queryByTestId('startup-loading')).toBeNull();
  expect(screen.getByText('Guest content')).toBeTruthy();
  expect(hideNativeSplash).toHaveBeenCalledTimes(1);
});

it('covers the app with one modal loading element and never brings it back', async () => {
  const surface = (ready: boolean) => (
    <StartupSurface ready={ready} presentable>
      <Text>App</Text>
    </StartupSurface>
  );
  const screen = await render(surface(false));
  expect(screen.queryByTestId('startup-loading')).toBeNull();
  await fireEvent(screen.getByTestId('native-startup-surface'), 'layout');
  expect(
    screen.getByTestId('startup-loading').props.accessibilityViewIsModal,
  ).toBe(true);
  await screen.rerender(surface(true));
  // The loop finished before its own layout arrived: the splash still hides once.
  await act(() => loop(screen).onFinished());
  expect(hideNativeSplash).toHaveBeenCalledTimes(1);
  await screen.rerender(surface(false));
  await fireEvent(screen.getByTestId('native-startup-surface'), 'layout');
  expect(screen.queryByTestId('startup-loading')).toBeNull();
  expect(hideNativeSplash).toHaveBeenCalledTimes(1);
});

it('keeps the native splash until ready while the theme or motion preference is unknown', async () => {
  mockMotionLoading = true;
  const content = () => (
    <AppStartup>
      <Text>App</Text>
    </AppStartup>
  );
  mockJournal = {
    repository: { accountId: 'synthetic-guest' },
    state: { ready: true, hydrationError: null },
  };
  const screen = await render(content());
  await fireEvent(screen.getByTestId('native-startup-surface'), 'layout');
  expect(screen.queryByTestId('startup-loading')).toBeNull();
  expect(hideNativeSplash).not.toHaveBeenCalled();
  mockMotionLoading = false;
  await screen.rerender(content());
  // Ready on the first presentable frame: no loop, straight to the app.
  expect(screen.queryByTestId('startup-loading')).toBeNull();
  expect(hideNativeSplash).toHaveBeenCalledTimes(1);
});

it.each(['pending', 'cleanup', 'deleted', 'welcome', 'no collection'] as const)(
  'exposes %s startup controls without waiting for an obsolete journal',
  async (state) => {
    if (state === 'welcome') mockIdentity.needsWelcome = true;
    else if (state === 'no collection') mockIdentity.collectionId = null;
    else mockIdentity.deletionStatus = state;
    mockJournal = { repository: null, state: null };
    const screen = await render(
      <AppStartup>
        <Text>Startup controls</Text>
      </AppStartup>,
    );
    expect(hideNativeSplash).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId('native-startup-surface'), 'layout');
    expect(hideNativeSplash).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Startup controls')).toBeTruthy();
  },
);

it('requires native layout even when ready, releases only once, and leaves web content unwrapped', async () => {
  const screen = await render(
    <StartupSurface ready>
      <Text>Ready</Text>
    </StartupSurface>,
  );
  expect(hideNativeSplash).not.toHaveBeenCalled();
  await fireEvent(screen.getByTestId('native-startup-surface'), 'layout');
  await screen.rerender(
    <StartupSurface ready={false}>
      <Text>Ready</Text>
    </StartupSurface>,
  );
  await screen.rerender(
    <StartupSurface ready>
      <Text>Ready</Text>
    </StartupSurface>,
  );
  expect(hideNativeSplash).toHaveBeenCalledTimes(1);
  await screen.unmount();
  jest.replaceProperty(Platform, 'OS', 'web');
  jest.mocked(hideNativeSplash).mockClear();
  const web = await render(
    <StartupSurface ready={false}>
      <Text>Web content</Text>
    </StartupSurface>,
  );
  expect(web.getByText('Web content')).toBeTruthy();
  expect(web.queryByTestId('native-startup-surface')).toBeNull();
  expect(hideNativeSplash).not.toHaveBeenCalled();
});
