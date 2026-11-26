import { SavingNotice } from './SavingNotice';
import {
  act,
  fireEvent,
  render,
  waitFor,
  within,
  type RenderResult,
} from '@testing-library/react-native';
import { Linking, StyleSheet, Text } from 'react-native';
import { SavingRecoveryPanel } from './SavingDetails';
import { SavingFeedbackShell, SavingSheetSurface } from './SavingFeedback';
import { savingCardCopy, savingRiskCopy } from './presentation';
import { useNoticeSpace } from '../../components/notice/clearance';
import {
  dismissActivityToasts,
  showRecoveryToast,
  showMessageToast,
} from '../../platform/toast/Toast';
import { contactFailureMessage, supportContact } from '../contact';
import { AccountRepository } from '../../data/activity/repository';
import {
  MemoryStorage,
  card,
  input,
  owner,
  otherOwner,
  today,
  zone,
} from '../../../test-support/journal';
let mockRepository: AccountRepository;
let mockConnected = true;
const mockActivity = {
  toastChannel: 'activity',
  setToastChannel(channel: string) {
    this.toastChannel = channel;
  },
};
const mockRouter = { push: jest.fn() };
type PanEvent = { translationX: number; velocityX: number; canceled?: boolean };
let mockPan: { onDeactivate?: (event: PanEvent) => void } = {};
jest.mock('react-native-gesture-handler', () => ({
  usePanGesture: (config: typeof mockPan) => {
    mockPan = config;
    return { config };
  },
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
  useSharedValue: (initial: number) => {
    let value = initial;
    return { get: () => value, set: (next: number) => (value = next) };
  },
  useAnimatedStyle: () => ({}),
  withTiming: (to: number, _config: unknown, done?: (ok: boolean) => void) => {
    done?.(true);
    return to;
  },
}));
jest.mock('../../platform/motion/motion', () => ({
  useReduceMotion: () => false,
}));
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (callback: () => void) => callback(),
}));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { platform: { ios: { buildNumber: '2' } } },
}));
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
const mockFeedback = jest.fn();
jest.mock('../../platform/haptics/haptics', () => ({
  useHapticFeedback: () => mockFeedback,
}));
jest.mock('../../platform/toast/Toast', () => ({
  ToastHost: ({ channel }: { channel: string }) => {
    const { View } = require('react-native');
    return <View testID={`toast-host-${channel}`} />;
  },
  showRecoveryToast: jest.fn(),
  dismissActivityToasts: jest.fn(),
  showMessageToast: jest.fn(),
}));
jest.mock('../providers/AppProvider', () => ({
  useRuntime: () => ({ activity: mockActivity }),
  useActivityState: () => {
    const { useSyncExternalStore } = require('react');
    const state = useSyncExternalStore(
      mockConnected ? mockRepository.store.subscribe : () => () => {},
      mockConnected ? mockRepository.store.getState : () => null,
    );
    return { repository: mockConnected ? mockRepository : null, state };
  },
}));
beforeEach(async () => {
  mockFeedback.mockClear();
  mockConnected = true;
  mockActivity.toastChannel = 'activity';
  mockRouter.push.mockReset();
  jest.mocked(showRecoveryToast).mockClear();
  jest.mocked(dismissActivityToasts).mockClear();
  jest.mocked(showMessageToast).mockClear();
  mockRepository = new AccountRepository({
    accountId: owner,
    storage: new MemoryStorage(),
    today,
    timeZone: zone,
  });
  mockRepository.setEnvironment({ active: true, online: false });
  await mockRepository.complete(input(), card);
});
const openUrl = jest.spyOn(Linking, 'openURL');
afterEach(() => {
  mockRepository.dispose();
  openUrl.mockReset();
});
afterAll(() => openUrl.mockRestore());
const offlineWarning = {
  visible: true,
  dismissed: false,
  episode: 1,
  online: false,
  storageFull: false,
};
function rejectFirst(
  code = 'NOT_FOUND',
  state: 'rejected' | 'auth' = 'rejected',
) {
  const journal = structuredClone(mockRepository.store.getState().journal);
  journal.operations[0]!.state = state;
  if (state === 'rejected') journal.operations[0]!.code = code;
  return journal;
}
/** Get help is the card's only dismissal: it hides once the email app opens. */
async function dismissWithHelp(screen: RenderResult) {
  openUrl.mockResolvedValueOnce(undefined);
  const [overlay] = screen.getAllByTestId('saving-notice-overlay');
  await fireEvent.press(
    within(overlay!).getByRole('button', { name: 'Get help' }),
  );
  await waitFor(() => expect(openUrl).toHaveBeenCalledWith(supportContact));
}
function TabBarSpace() {
  useNoticeSpace(94);
  return null;
}

it('floats the card at the bottom, clear of layout', async () => {
  mockRepository.store.setState({ hydrationError: 'unreadable' });
  const screen = await render(
    <>
      <SavingNotice />
      <Text>Route control</Text>
    </>,
  );
  const overlay = screen.getByTestId('saving-notice-overlay');
  expect(overlay.props.pointerEvents).toBe('box-none');
  const style = StyleSheet.flatten(overlay.props.style);
  expect(style).toMatchObject({
    position: 'absolute',
    bottom: 50,
    left: 16,
    right: 16,
  });
  expect(style.top).toBeUndefined();
  expect(screen.queryByText('Details')).toBeNull();
  expect(screen.getByText('Route control')).toBeTruthy();
});
it('closes the card with the × until a new problem shows it again', async () => {
  mockRepository.store.setState({ warning: offlineWarning });
  const screen = await render(<SavingNotice />);
  await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByTestId('saving-notice-overlay')).toBeNull();
  await act(() =>
    mockRepository.store.setState({ hydrationError: 'unreadable' }),
  );
  expect(screen.getByTestId('saving-notice-overlay')).toBeTruthy();
});
it('closes the card on a long or quick sideways swipe, not a short one', async () => {
  mockRepository.store.setState({ warning: offlineWarning });
  const screen = await render(<SavingNotice />);
  await act(() => mockPan.onDeactivate?.({ translationX: 40, velocityX: 100 }));
  expect(screen.getByTestId('saving-notice-overlay')).toBeTruthy();
  await act(() =>
    mockPan.onDeactivate?.({ translationX: 120, velocityX: 0, canceled: true }),
  );
  expect(screen.getByTestId('saving-notice-overlay')).toBeTruthy();
  await act(() =>
    mockPan.onDeactivate?.({ translationX: -20, velocityX: -900 }),
  );
  expect(screen.queryByTestId('saving-notice-overlay')).toBeNull();
});
it('sits just above the tab bar while it is mounted', async () => {
  mockRepository.store.setState({ warning: offlineWarning });
  const screen = await render(
    <>
      <TabBarSpace />
      <SavingNotice />
    </>,
  );
  expect(
    StyleSheet.flatten(screen.getByTestId('saving-notice-overlay').props.style)
      .bottom,
  ).toBe(108);
  await screen.rerender(<SavingNotice />);
  expect(
    StyleSheet.flatten(screen.getByTestId('saving-notice-overlay').props.style)
      .bottom,
  ).toBe(50);
});
it.each([
  [
    'offline',
    { warning: offlineWarning },
    'You’re offline. We’ll save when you’re back.',
    null,
  ],
  [
    'storage full',
    { warning: { ...offlineWarning, online: true, storageFull: true } },
    'Your phone is full. Free up space so JustGO can save.',
    null,
  ],
  [
    'storage full while offline',
    { warning: { ...offlineWarning, storageFull: true } },
    'Your phone is full. Free up space so JustGO can save.',
    null,
  ],
  [
    'unknown',
    { warning: { ...offlineWarning, online: true } },
    'Couldn’t save just now.',
    null,
  ],
  [
    'unreadable',
    { hydrationError: 'unreadable' as const },
    'Your entries didn’t load. Close and reopen JustGO.',
    'Get help',
  ],
])(
  'says plainly what is wrong when %s',
  async (_cause, patch, message, button) => {
    mockRepository.store.setState(patch);
    const screen = await render(<SavingNotice />);
    const overlay = screen.getByTestId('saving-notice-overlay');
    expect(within(overlay).getByRole('alert')).toHaveTextContent(message);
    const buttons = within(overlay).queryAllByRole('button');
    expect(buttons.map((node) => node.props.accessibilityLabel)).toEqual(
      button ? [button, 'Close'] : ['Close'],
    );
  },
);
it('names a refused entry, a refused reflection and several refusals', async () => {
  const screen = await render(<SavingNotice />);
  await act(() => mockRepository.store.setState({ journal: rejectFirst() }));
  expect(screen.getByRole('alert')).toHaveTextContent(
    'An entry didn’t upload. It’s still on your phone.',
  );
  expect(screen.getByRole('button', { name: 'Get help' })).toBeTruthy();
  // A reflection added after its completion uploaded travels as a patch.
  const journal = rejectFirst('INVALID_REQUEST');
  const create = journal.operations[0]!;
  journal.operations = [
    {
      ...create,
      id: '20000000-0000-4000-8000-000000000002',
      kind: 'patch',
      input: {
        submissionId: '20000000-0000-4000-8000-000000000002',
        expectedReflectionRevision: 0,
        reflection: { text: 'Retained writing' },
      },
      bound: true,
      dependsOn: null,
    },
  ];
  await act(() => mockRepository.store.setState({ journal }));
  expect(screen.getByRole('alert')).toHaveTextContent(
    'A reflection didn’t upload. It’s still on your phone.',
  );
  const both = structuredClone(journal);
  both.operations.push({ ...rejectFirst().operations[0]! });
  await act(() => mockRepository.store.setState({ journal: both }));
  expect(both.operations.length).toBeGreaterThan(1);
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Some entries didn’t upload. They’re still on your phone.',
  );
  // The private writing never reaches the card.
  expect(screen.queryByText('Retained writing')).toBeNull();
});
it('puts the most pressing cause first', () => {
  const state = mockRepository.store.getState();
  const auth = { ...state, journal: rejectFirst('NOT_FOUND', 'auth') };
  expect(savingCardCopy(auth)?.action).toBe('sign-in');
  expect(savingCardCopy({ ...auth, warning: offlineWarning })?.icon).toBe(
    'offline',
  );
  expect(
    savingCardCopy({
      ...auth,
      warning: offlineWarning,
      hydrationError: 'unreadable',
    })?.message,
  ).toMatch(/didn’t load/);
  expect(savingCardCopy(state)).toBeNull();
});
it('sends an expired sign-in to recovery once the sheet owner approves', async () => {
  mockRepository.store.setState({ journal: rejectFirst('NOT_FOUND', 'auth') });
  let resume: (() => void) | undefined;
  const screen = await render(
    <SavingSheetSurface
      onLeave={(proceed) => {
        resume = proceed;
      }}
    />,
  );
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Sign in again to keep saving.',
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
  expect(mockRouter.push).not.toHaveBeenCalled();
  await act(() => resume?.());
  expect(mockRouter.push).toHaveBeenCalledWith('/recovery');
  // The card stays until the sign-in fixes it.
  expect(screen.getByTestId('saving-notice-overlay')).toBeTruthy();
});
it('offers no page navigation in the active challenge', async () => {
  mockRepository.store.setState({ journal: rejectFirst('NOT_FOUND', 'auth') });
  const screen = await render(<SavingSheetSurface navigationEnabled={false} />);
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Sign in again to keep saving.',
  );
  expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
  await screen.rerender(<SavingSheetSurface />);
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
  expect(mockRouter.push).toHaveBeenCalledWith('/recovery');
});
it.each([false, true])(
  'opens private support, keeps the card when that fails and hides it once it opens (sheet=%s)',
  async (sheet) => {
    openUrl.mockRejectedValueOnce(new Error('native detail'));
    mockRepository.store.setState({ hydrationError: 'unreadable' });
    const screen = await render(
      sheet ? <SavingSheetSurface /> : <SavingNotice />,
    );
    const help = screen.getByRole('button', { name: 'Get help' });
    await fireEvent.press(help);
    await waitFor(() =>
      expect(showMessageToast).toHaveBeenCalledWith(
        sheet ? 'activity-sheet' : 'activity',
        contactFailureMessage,
      ),
    );
    expect(screen.getByTestId('saving-notice-overlay')).toBeTruthy();
    await dismissWithHelp(screen);
    await waitFor(() =>
      expect(screen.queryByTestId('saving-notice-overlay')).toBeNull(),
    );
    expect(openUrl).toHaveBeenNthCalledWith(2, supportContact);
    expect(mockRepository.store.getState().hydrationError).toBe('unreadable');
  },
);
it('keeps every detail in Settings › Data after Get help hides the card', async () => {
  mockRepository.store.setState({ hydrationError: 'unreadable' });
  const screen = await render(
    <>
      <SavingNotice />
      <SavingRecoveryPanel />
    </>,
  );
  await dismissWithHelp(screen);
  await waitFor(() =>
    expect(screen.queryByTestId('saving-notice-overlay')).toBeNull(),
  );
  expect(screen.getByTestId('saving-recovery-panel')).toBeTruthy();
  expect(screen.getByText(/existing data has been kept/)).toBeTruthy();
});
it('shows only a fixed storage identifier and native build in opt-in Dev details', async () => {
  const flag = process.env.EXPO_PUBLIC_JUSTGO_DEV_DIAGNOSTICS;
  try {
    process.env.EXPO_PUBLIC_JUSTGO_DEV_DIAGNOSTICS = '1';
    mockRepository.store.setState({
      hydrationError: 'unreadable',
      hydrationDiagnostic: 'NATIVE_SQLITE_MODULE',
    });
    const screen = await render(<SavingRecoveryPanel />);
    expect(screen.getByTestId('saving-storage-diagnostic')).toHaveTextContent(
      /NATIVE_SQLITE_MODULE.*Installed build: 2/,
    );
    process.env.EXPO_PUBLIC_JUSTGO_DEV_DIAGNOSTICS = '0';
    await screen.rerender(<SavingRecoveryPanel />);
    expect(screen.queryByTestId('saving-storage-diagnostic')).toBeNull();
  } finally {
    if (flag === undefined)
      delete process.env.EXPO_PUBLIC_JUSTGO_DEV_DIAGNOSTICS;
    else process.env.EXPO_PUBLIC_JUSTGO_DEV_DIAGNOSTICS = flag;
  }
});
it('keeps unreadable storage and retained failed records readable in Data', async () => {
  const screen = await render(<SavingRecoveryPanel />);
  await act(() =>
    mockRepository.store.setState({ hydrationError: 'unreadable' }),
  );
  expect(screen.getByText(/existing data has been kept/)).toBeTruthy();
  const journal = structuredClone(mockRepository.store.getState().journal);
  const operation = journal.operations[0]!;
  operation.state = 'rejected';
  operation.code = 'ACCESS_REQUIRED';
  operation.requestId = 'safe-reference';
  await act(() => mockRepository.store.setState({ journal }));
  expect(screen.getByText(/subscription coverage/)).toBeTruthy();
  expect(screen.getByText('Reference: safe-reference')).toBeTruthy();
  operation.code = 'NOT_FOUND';
  await act(() =>
    mockRepository.store.setState({ journal: structuredClone(journal) }),
  );
  expect(screen.getByText(/server couldn’t find/)).toBeTruthy();
  operation.code = 'INVALID_REQUEST';
  await act(() =>
    mockRepository.store.setState({ journal: structuredClone(journal) }),
  );
  expect(screen.getByText(/Repeating the same request/)).toBeTruthy();
  operation.state = 'auth';
  await act(() =>
    mockRepository.store.setState({ journal: structuredClone(journal) }),
  );
  await fireEvent.press(
    screen.getByRole('button', { name: 'Recover account' }),
  );
  expect(mockRouter.push).toHaveBeenCalledWith('/recovery');
});
it('opens locally preserved writing from Data alongside a rejected completion', async () => {
  await mockRepository.submitReflection(
    input().id,
    '20000000-0000-4000-8000-000000000002',
    { text: 'Retained writing' },
  );
  const journal = structuredClone(mockRepository.store.getState().journal);
  const operation = journal.operations[0]!;
  operation.state = 'rejected';
  operation.code = 'INVALID_REQUEST';
  mockRepository.store.setState({ journal });
  const screen = await render(<SavingRecoveryPanel />);
  expect(screen.getByText('Retained writing')).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Review reflection' }),
  );
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/reflection',
    params: { attemptId: input().id, source: 'recovery' },
  });
});
it('buzzes once when the card appears in the open app, and not for a card already there', async () => {
  mockRepository.store.setState({ ready: true });
  const screen = await render(
    <SavingFeedbackShell>
      <Text>App</Text>
    </SavingFeedbackShell>,
  );
  expect(mockFeedback).not.toHaveBeenCalled();
  await act(() => mockRepository.store.setState({ warning: offlineWarning }));
  expect(mockFeedback.mock.calls).toEqual([['error']]);
  // A changed episode of the same visible card stays quiet.
  await act(() =>
    mockRepository.store.setState({
      warning: { ...offlineWarning, episode: 2 },
    }),
  );
  expect(mockFeedback).toHaveBeenCalledTimes(1);
  await act(() => mockRepository.store.setState({ warning: null }));
  await act(() => mockRepository.store.setState({ warning: offlineWarning }));
  expect(mockFeedback).toHaveBeenCalledTimes(2);
  await screen.unmount();
  mockFeedback.mockClear();
  // Loading saved data that already has a problem stays quiet.
  mockRepository.store.setState({ ready: false, warning: null });
  const launch = await render(
    <SavingFeedbackShell>
      <Text>App</Text>
    </SavingFeedbackShell>,
  );
  await act(() =>
    mockRepository.store.setState({ ready: true, warning: offlineWarning }),
  );
  expect(launch.getByTestId('saving-risk-banner')).toBeTruthy();
  expect(mockFeedback).not.toHaveBeenCalled();
});
it('removes account presentation on disconnection and ignores recovery while the account is parked', async () => {
  const screen = await render(
    <SavingFeedbackShell>
      <Text>App</Text>
    </SavingFeedbackShell>,
  );
  await act(() =>
    mockRepository.store.setState({
      warning: { ...offlineWarning, storageFull: true },
    }),
  );
  expect(screen.getByTestId('saving-risk-banner')).toBeTruthy();
  mockConnected = false;
  await screen.rerender(
    <SavingFeedbackShell>
      <Text>Recovery route</Text>
    </SavingFeedbackShell>,
  );
  expect(screen.queryByTestId('saving-risk-banner')).toBeNull();
  expect(dismissActivityToasts).toHaveBeenCalled();
  await act(() =>
    mockRepository.store.setState({ warning: null, recoverySequence: 1 }),
  );
  mockConnected = true;
  await screen.rerender(
    <SavingFeedbackShell>
      <Text>Recovered account</Text>
    </SavingFeedbackShell>,
  );
  expect(showRecoveryToast).not.toHaveBeenCalled();
});
it('keeps the risk card until saving recovers, then announces exactly one recovery', async () => {
  const screen = await render(
    <SavingFeedbackShell>
      <Text>Route content</Text>
    </SavingFeedbackShell>,
  );
  await act(() => mockRepository.store.setState({ warning: offlineWarning }));
  expect(screen.getByTestId('saving-risk-banner')).toBeTruthy();
  expect(showRecoveryToast).not.toHaveBeenCalled();
  await act(() =>
    mockRepository.store.setState({ warning: null, recoverySequence: 1 }),
  );
  expect(screen.queryByTestId('saving-risk-banner')).toBeNull();
  expect(showRecoveryToast).toHaveBeenCalledTimes(1);
  expect(showRecoveryToast).toHaveBeenCalledWith('activity', `${owner}:1`);
  await screen.rerender(
    <SavingFeedbackShell>
      <Text>Another route</Text>
    </SavingFeedbackShell>,
  );
  expect(showRecoveryToast).toHaveBeenCalledTimes(1);
});
it('does not confuse a backend outage with an offline phone or infer storage full', () => {
  const online = { ...offlineWarning, online: true };
  expect(savingRiskCopy(online)).toMatch(/can’t save/);
  expect(savingRiskCopy(online)).not.toMatch(/offline|full/);
  expect(savingRiskCopy({ ...online, storageFull: true })).toMatch(
    /storage is full/,
  );
  expect(savingRiskCopy(offlineWarning)).toMatch(/offline/);
});
it('presents notices within a covering sheet and routes the sole toast to that host', async () => {
  const screen = await render(
    <SavingFeedbackShell>
      <SavingSheetSurface />
    </SavingFeedbackShell>,
  );
  expect(mockActivity.toastChannel).toBe('activity-sheet');
  await act(() => mockRepository.store.setState({ recoverySequence: 1 }));
  expect(showRecoveryToast).toHaveBeenCalledWith(
    'activity-sheet',
    `${owner}:1`,
  );
  await screen.rerender(
    <SavingFeedbackShell>
      <Text>Closed sheet</Text>
    </SavingFeedbackShell>,
  );
  expect(mockActivity.toastChannel).toBe('activity');
  expect(showRecoveryToast).toHaveBeenCalledTimes(1);
});
it('mirrors a saving notice in a temporary native cover without duplicating or releasing the destination toast host', async () => {
  mockRepository.store.setState({
    warning: { ...offlineWarning, storageFull: true },
  });
  const surfaces = (covered: boolean) => (
    <>
      {covered && <SavingSheetSurface key="cover" toastHostEnabled={false} />}
      <SavingSheetSurface key="destination" />
    </>
  );
  const screen = await render(surfaces(true));
  expect(screen.getAllByTestId('saving-risk-banner')).toHaveLength(2);
  expect(screen.getAllByTestId('toast-host-activity-sheet')).toHaveLength(1);
  expect(mockActivity.toastChannel).toBe('activity-sheet');
  await screen.rerender(surfaces(false));
  expect(screen.getAllByTestId('saving-risk-banner')).toHaveLength(1);
  expect(mockActivity.toastChannel).toBe('activity-sheet');
  await screen.unmount();
  expect(mockActivity.toastChannel).toBe('activity');
});
it('clears stale account feedback without treating switching accounts as recovery', async () => {
  const screen = await render(
    <SavingFeedbackShell>
      <Text>Account A</Text>
    </SavingFeedbackShell>,
  );
  const old = mockRepository;
  mockRepository = new AccountRepository({
    accountId: otherOwner,
    storage: new MemoryStorage(),
    today,
    timeZone: zone,
  });
  mockRepository.store.setState({ recoverySequence: 3 });
  await screen.rerender(
    <SavingFeedbackShell>
      <Text>Account B</Text>
    </SavingFeedbackShell>,
  );
  expect(dismissActivityToasts).toHaveBeenCalled();
  expect(showRecoveryToast).not.toHaveBeenCalled();
  old.dispose();
});
it('keeps a hidden card hidden when a sheet opens over the app', async () => {
  mockRepository.store.setState({ hydrationError: 'unreadable' });
  const shell = (sheet: boolean) => (
    <SavingFeedbackShell>
      {sheet ? <SavingSheetSurface /> : <Text>Route content</Text>}
    </SavingFeedbackShell>
  );
  const screen = await render(shell(false));
  await dismissWithHelp(screen);
  await waitFor(() =>
    expect(screen.queryByTestId('saving-notice-overlay')).toBeNull(),
  );
  await screen.rerender(shell(true));
  expect(screen.queryByTestId('saving-notice-overlay')).toBeNull();
  await act(() => mockRepository.store.setState({ hydrationError: null }));
  await act(() => mockRepository.store.setState({ journal: rejectFirst() }));
  expect(screen.getAllByTestId('saving-notice-overlay')).toHaveLength(2);
});
it('announces a resolved storage failure again when it returns', async () => {
  mockRepository.store.setState({ hydrationError: 'unreadable' });
  const screen = await render(<SavingNotice />);
  await dismissWithHelp(screen);
  await waitFor(() =>
    expect(screen.queryByTestId('saving-notice-overlay')).toBeNull(),
  );
  await act(() => mockRepository.store.setState({ hydrationError: null }));
  await act(() =>
    mockRepository.store.setState({ hydrationError: 'unreadable' }),
  );
  expect(screen.getByTestId('saving-notice-overlay')).toBeTruthy();
});
it('announces a storage failure that resolves and returns inside one batched render (#416)', async () => {
  mockRepository.store.setState({ hydrationError: 'unreadable' });
  const screen = await render(<SavingNotice />);
  await dismissWithHelp(screen);
  await waitFor(() =>
    expect(screen.queryByTestId('saving-notice-overlay')).toBeNull(),
  );
  await act(() => {
    mockRepository.store.setState({ hydrationError: null });
    mockRepository.store.setState({ hydrationError: 'unreadable' });
  });
  expect(screen.getByTestId('saving-notice-overlay')).toBeTruthy();
});
