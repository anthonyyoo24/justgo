import { fireEvent, render } from '@testing-library/react-native';
import { SuccessScreen } from './SuccessScreen';
import type { Attempt } from '@justgo/contracts';
import {
  attempt,
  loggedAttempt,
  today,
  uuid,
  owner as mockOwner,
} from '../../../../test-support/journal';
let mockId: string | undefined;
let mockAccount: object | null;
let mockCollectionId: string | null;
const mockGetAttempt = jest.fn();
/** The saved journal Continue reads, holding these completions. */
const journal = (...attempts: Attempt[]) => ({
  period: { today },
  journal: {
    records: Object.fromEntries(
      attempts.map((saved) => [saved.id, { attempt: saved, rejected: null }]),
    ),
  },
  localEntries: {},
});
let mockJournal: ReturnType<typeof journal>;
let mockReady: boolean;
const mockRuntime = {
  challenges: {
    dismissSuccess: jest.fn(),
    getSnapshot: () => ({ success: attempt() }),
  },
};
const mockRouter = { replace: jest.fn() };
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ attemptId: mockId }),
  useRouter: () => mockRouter,
  Link: () => null,
}));
const mockRepository = {
  accountId: mockOwner,
  getAttempt: mockGetAttempt,
  store: { getState: () => mockJournal },
};
jest.mock('../../../app-support/providers/AppProvider', () => ({
  useRuntime: () => mockRuntime,
  useActivityState: () => ({
    repository: mockRepository,
    state: { ...mockJournal, ready: mockReady },
  }),
  useIdentity: () => ({ account: mockAccount, collectionId: mockCollectionId }),
  useJournal: () => mockRepository,
}));
beforeEach(() => {
  mockId = uuid(1);
  mockAccount = { userId: mockOwner };
  mockCollectionId = null;
  mockGetAttempt.mockReturnValue(attempt());
  // A later completion today, so Continue goes straight to Reflection.
  mockJournal = journal(attempt(0), attempt());
  mockReady = true;
  mockRouter.replace.mockClear();
  mockRuntime.challenges.dismissSuccess.mockClear();
});
it('celebrates a local completion and continues without an HTTP lookup', async () => {
  const screen = await render(<SuccessScreen />);
  expect(screen.getByText('That’s a win!')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(mockRouter.replace).toHaveBeenCalledWith({
    pathname: '/reflection',
    params: { attemptId: uuid(1) },
  });
  expect(mockRuntime.challenges.dismissSuccess).not.toHaveBeenCalled();
});
it('names the place of a logged approach, which has no opener', async () => {
  mockGetAttempt.mockReturnValue({ ...loggedAttempt(), venue: 'bookstore' });
  const screen = await render(<SuccessScreen />);
  expect(
    screen.getByText(
      'You did an approach at a bookstore.\nTake a moment to enjoy it.',
    ),
  ).toBeTruthy();
  expect(screen.queryByText(/opener/)).toBeNull();
});
it('opens the streak after the first completion of the day, and Reflection after a later one', async () => {
  mockJournal = journal(attempt());
  const screen = await render(<SuccessScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(mockRouter.replace).toHaveBeenLastCalledWith({
    pathname: '/streak',
    params: { attemptId: uuid(1) },
  });
  mockJournal = journal(attempt(), attempt(2));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(mockRouter.replace).toHaveBeenLastCalledWith({
    pathname: '/reflection',
    params: { attemptId: uuid(1) },
  });
});
it('continues a guest completion from its matching collection and rejects another collection', async () => {
  mockAccount = null;
  mockCollectionId = mockOwner;
  const screen = await render(<SuccessScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(mockRouter.replace).toHaveBeenCalledWith({
    pathname: '/reflection',
    params: { attemptId: uuid(1) },
  });
  mockCollectionId = uuid(99);
  await screen.rerender(<SuccessScreen />);
  expect(screen.queryByText('That’s a win!')).toBeNull();
});
it('does not show a different attempt or the old account result', async () => {
  mockId = uuid(2);
  mockGetAttempt.mockReturnValue(undefined);
  const screen = await render(<SuccessScreen />);
  expect(screen.queryByText('That’s a win!')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to Home' }));
  expect(mockRuntime.challenges.dismissSuccess).toHaveBeenCalled();
  mockId = uuid(1);
  mockAccount = null;
  await screen.rerender(<SuccessScreen />);
  expect(screen.queryByText('That’s a win!')).toBeNull();
});
it('handles a route with no completion ID', async () => {
  mockId = undefined;
  const screen = await render(<SuccessScreen />);
  expect(
    screen.getByText('Complete an opener to see its result here.'),
  ).toBeTruthy();
});
it('shows nothing until saved activity loads, then the completion', async () => {
  mockReady = false;
  mockGetAttempt.mockReturnValue(undefined);
  const screen = await render(<SuccessScreen />);
  expect(screen.getByTestId('success-loading')).toBeTruthy();
  expect(screen.queryByText('Your completed opener')).toBeNull();
  expect(screen.queryByText('That’s a win!')).toBeNull();
  mockReady = true;
  mockGetAttempt.mockReturnValue(attempt());
  await screen.rerender(<SuccessScreen />);
  expect(screen.queryByTestId('success-loading')).toBeNull();
  expect(screen.getByText('That’s a win!')).toBeTruthy();
});
