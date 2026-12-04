import { act, fireEvent, render } from '@testing-library/react-native';
import { AppearanceContext } from '../../platform/appearance/appearance';
import { themes } from '../../theme/palettes';
import type { TrialReminderSnapshot } from './trial-reminder';
import { TrialReminderPrompt, trialReminderCopy } from './TrialReminderPrompt';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../test-support/svg'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../platform/motion/motion', () => ({
  useReduceMotion: () => true,
}));

const explaining: TrialReminderSnapshot = {
  permission: 'undetermined',
  trialEndsAt: Date.parse('2026-12-10T09:00:00.000Z'),
  remindAt: Date.parse('2026-12-08T09:00:00.000Z'),
  explain: true,
};

const mockReminder = {
  snapshot: explaining,
  listeners: new Set<() => void>(),
  getSnapshot: () => mockReminder.snapshot,
  subscribe: (listener: () => void) => {
    mockReminder.listeners.add(listener);
    return () => mockReminder.listeners.delete(listener);
  },
  requestPermission: jest.fn(() => Promise.resolve()),
  dismiss: jest.fn(() => Promise.resolve()),
};
jest.mock('../providers/AppProvider', () => ({
  useRuntime: () => ({ trialReminder: mockReminder }),
}));

const publish = (snapshot: TrialReminderSnapshot) =>
  act(() => {
    mockReminder.snapshot = snapshot;
    mockReminder.listeners.forEach((listener) => listener());
  });

const renderPrompt = () =>
  render(
    <AppearanceContext.Provider
      value={{
        ...themes.dark,
        loading: false,
        saving: false,
        error: null,
        setAppearance: async () => {},
      }}
    >
      <TrialReminderPrompt />
    </AppearanceContext.Provider>,
  );

beforeEach(() => {
  mockReminder.snapshot = explaining;
  mockReminder.listeners.clear();
  mockReminder.requestPermission.mockClear();
  mockReminder.dismiss.mockClear();
});

it('explains the reminder and asks iOS only after Remind me', async () => {
  const screen = await renderPrompt();
  expect(screen.getByText(trialReminderCopy.title)).toBeOnTheScreen();
  expect(
    screen.getByText(
      'We’ll remind you 2 days before your trial ends, so you can cancel in Settings if JustGO isn’t for you.',
    ),
  ).toBeOnTheScreen();
  expect(mockReminder.requestPermission).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('button', { name: 'Remind me' }));
  expect(mockReminder.requestPermission).toHaveBeenCalledTimes(1);
  expect(mockReminder.dismiss).not.toHaveBeenCalled();
  expect(screen.queryByTestId('trial-reminder-sheet')).toBeNull();
});

it('ends the question on Not now without asking iOS', async () => {
  const screen = await renderPrompt();
  await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
  expect(mockReminder.dismiss).toHaveBeenCalledTimes(1);
  expect(mockReminder.requestPermission).not.toHaveBeenCalled();
  expect(screen.queryByTestId('trial-reminder-sheet')).toBeNull();
});

it('stays closed once answered while the answer is saved', async () => {
  const screen = await renderPrompt();
  await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
  // The saved answer has not reached the snapshot yet.
  await publish({ ...explaining });
  expect(screen.queryByTestId('trial-reminder-sheet')).toBeNull();
});

it('waits for a trial that needs the question', async () => {
  mockReminder.snapshot = { ...explaining, explain: false };
  const screen = await renderPrompt();
  expect(screen.queryByTestId('trial-reminder-sheet')).toBeNull();
  await publish(explaining);
  expect(screen.getByTestId('trial-reminder-sheet')).toBeOnTheScreen();
});
