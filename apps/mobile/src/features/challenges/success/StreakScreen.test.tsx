import { fireEvent, render } from '@testing-library/react-native';
import type { Attempt } from '@justgo/contracts';
import { StreakScreen } from './StreakScreen';
import {
  attempt,
  today,
  uuid,
  owner as mockOwner,
} from '../../../../test-support/journal';

const journal = (...attempts: Attempt[]) => ({
  period: { today },
  journal: {
    records: Object.fromEntries(
      attempts.map((saved) => [saved.id, { attempt: saved, rejected: null }]),
    ),
  },
  localEntries: {},
});
let mockId: string | undefined;
let mockAccount: object | null;
let mockJournal: ReturnType<typeof journal> | null;
const mockGetAttempt = jest.fn();
const mockRuntime = { challenges: { dismissSuccess: jest.fn() } };
const mockRouter = { replace: jest.fn() };
const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ attemptId: mockId }),
  useRouter: () => mockRouter,
  Redirect: (props: { href: unknown }) => {
    mockRedirect(props.href);
    return null;
  },
}));
jest.mock('../../../app-support/providers/AppProvider', () => ({
  useRuntime: () => mockRuntime,
  useIdentity: () => ({ account: mockAccount, collectionId: null }),
  useActivityState: () => ({
    repository: { accountId: mockOwner, getAttempt: mockGetAttempt },
    state: mockJournal && { ...mockJournal, ready: true },
  }),
}));
beforeEach(() => {
  mockId = uuid(1);
  mockAccount = { userId: mockOwner };
  mockJournal = journal(attempt());
  mockGetAttempt.mockReturnValue(attempt());
  mockRouter.replace.mockClear();
  mockRedirect.mockClear();
});

it('shows day 1 for a first completion and continues to its Reflection', async () => {
  const screen = await render(<StreakScreen />);
  expect(
    screen.getByRole('header', { name: 'Day 1 of your streak' }),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(mockRouter.replace).toHaveBeenCalledWith({
    pathname: '/reflection',
    params: { attemptId: uuid(1) },
  });
});

it('counts the current streak from the saved journal', async () => {
  mockJournal = journal(
    { ...attempt(2), activityDate: '2026-10-03' },
    { ...attempt(3), activityDate: '2026-10-04' },
    attempt(),
  );
  const screen = await render(<StreakScreen />);
  expect(
    screen.getByRole('header', { name: 'Day 3 of your streak' }),
  ).toBeTruthy();
});

it('shows no streak for an attempt this owner does not have', async () => {
  mockGetAttempt.mockReturnValue(undefined);
  const screen = await render(<StreakScreen />);
  expect(screen.queryByText('Day 1 of your streak')).toBeNull();
  expect(screen.getByRole('button', { name: 'Back to Home' })).toBeTruthy();
  mockGetAttempt.mockReturnValue(attempt());
  mockAccount = { userId: uuid(99) };
  await screen.rerender(<StreakScreen />);
  expect(screen.queryByText('Day 1 of your streak')).toBeNull();
});

it('goes on to Reflection when the journal holds no streak', async () => {
  mockJournal = journal();
  await render(<StreakScreen />);
  expect(mockRedirect).toHaveBeenCalledWith({
    pathname: '/reflection',
    params: { attemptId: uuid(1) },
  });
});

it('sends a typed link for a later completion that day on to Reflection', async () => {
  mockId = uuid(2);
  mockGetAttempt.mockReturnValue(attempt(2));
  mockJournal = journal(attempt(), attempt(2));
  const screen = await render(<StreakScreen />);
  expect(screen.queryByRole('header', { name: /of your streak$/ })).toBeNull();
  expect(mockRedirect).toHaveBeenCalledWith({
    pathname: '/reflection',
    params: { attemptId: uuid(2) },
  });
});

it('waits for saved activity before it decides, then shows the streak', async () => {
  mockJournal = null;
  const screen = await render(<StreakScreen />);
  expect(mockRedirect).not.toHaveBeenCalled();
  expect(screen.queryByRole('header', { name: /of your streak$/ })).toBeNull();
  mockJournal = journal(attempt());
  await screen.rerender(<StreakScreen />);
  expect(mockRedirect).not.toHaveBeenCalled();
  expect(
    screen.getByRole('header', { name: 'Day 1 of your streak' }),
  ).toBeTruthy();
});
