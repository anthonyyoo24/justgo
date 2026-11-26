import { act, renderHook } from '@testing-library/react-native';
import { useSignInHandoff } from './useSignInHandoff';

let mockIdentity = {
  account: { userId: 'owner-a', sessionId: 'session-a' } as {
    userId: string;
    sessionId: string;
  } | null,
  busy: false,
  deletionStatus: null as string | null,
};
let mockJournalState = { ready: true, hydrationError: null as string | null };
let mockDeck = {
  selected: 'streets',
  queues: { streets: { cards: ['card'] } } as Record<
    string,
    { cards: string[] }
  >,
};
const mockRepository = {
  accountId: 'owner-a',
  store: { getState: () => mockJournalState },
};
const mockChallenges = {
  refresh: jest.fn<Promise<void>, []>(),
  getSnapshot: () => mockDeck,
};
jest.mock('../../providers/AppProvider', () => ({
  useIdentity: () => mockIdentity,
  useJournal: () => mockRepository,
  useRuntime: () => ({ challenges: mockChallenges }),
}));

function deferred() {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
beforeEach(() => {
  mockIdentity = {
    account: { userId: 'owner-a', sessionId: 'session-a' },
    busy: false,
    deletionStatus: null,
  };
  mockJournalState = { ready: true, hydrationError: null };
  mockDeck = { selected: 'streets', queues: { streets: { cards: ['card'] } } };
  mockRepository.accountId = 'owner-a';
  mockChallenges.refresh.mockReset().mockResolvedValue(undefined);
});

it('holds the provider page through slow account and catalog preparation, then enters Challenges directly with no access check', async () => {
  mockIdentity.busy = true;
  const pending = deferred();
  mockChallenges.refresh.mockReturnValue(pending.promise);
  const { result, rerender } = await renderHook(() =>
    useSignInHandoff(true, false),
  );
  expect(result.current.destination).toBeNull();
  expect(mockChallenges.refresh).not.toHaveBeenCalled();
  mockIdentity.busy = false;
  await rerender({});
  expect(result.current.destination).toBeNull();
  expect(mockChallenges.refresh).toHaveBeenCalledTimes(1);
  await act(async () => pending.resolve());
  expect(result.current.destination).toBe('/(tabs)');
  expect(result.current.error).toBe('');
});

it('returns owner-authenticated import to Data without waiting for a catalog', async () => {
  const { result } = await renderHook(() => useSignInHandoff(true, true));
  expect(result.current.destination).toBe('/data');
  expect(mockChallenges.refresh).not.toHaveBeenCalled();
});

const openersError =
  'Your challenges couldn’t load. Check your connection and try again.';
const journalError =
  'Your saved entries on this phone couldn’t load. Try again.';

it.each([
  ['missing cards', openersError, undefined],
  ['storage failure', journalError, 'Try again'],
  ['unready journal', journalError, 'Try again'],
  ['rejected refresh', openersError, undefined],
])(
  'shows a recoverable preparation error that names what failed for %s and retries without another provider login',
  async (failure, message, retryLabel) => {
    if (failure === 'missing cards') mockDeck.queues = {};
    if (failure === 'storage failure')
      mockJournalState.hydrationError = 'unreadable';
    if (failure === 'unready journal') mockJournalState.ready = false;
    if (failure === 'rejected refresh')
      mockChallenges.refresh.mockRejectedValueOnce(new Error('offline'));
    const { result } = await renderHook(() => useSignInHandoff(true, false));
    await act(async () => {});
    expect(result.current.destination).toBeNull();
    expect(result.current.error).toBe(message);
    expect(result.current.retryLabel).toBe(retryLabel);
    mockDeck.queues = { streets: { cards: ['cached-card'] } };
    mockJournalState.hydrationError = null;
    mockJournalState.ready = true;
    await act(async () => result.current.retry());
    expect(result.current.destination).toBe('/(tabs)');
    expect(mockChallenges.refresh).toHaveBeenCalledTimes(2);
  },
);

it.each(['blur', 'session change', 'owner change'])(
  'ignores a late catalog result after %s',
  async (change) => {
    const old = deferred();
    const next = deferred();
    mockChallenges.refresh
      .mockReturnValueOnce(old.promise)
      .mockReturnValueOnce(next.promise);
    let focused = true;
    const { result, rerender } = await renderHook(() =>
      useSignInHandoff(focused, false),
    );
    if (change === 'blur') focused = false;
    if (change === 'session change')
      mockIdentity.account = { userId: 'owner-a', sessionId: 'session-b' };
    if (change === 'owner change')
      mockIdentity.account = { userId: 'owner-b', sessionId: 'session-b' };
    await rerender({});
    await act(async () => old.resolve());
    expect(result.current.destination).toBeNull();
    expect(result.current.error).toBe('');
  },
);

it('never prepares another collection or a deleted account', async () => {
  mockRepository.accountId = 'other-owner';
  const { result, rerender } = await renderHook(() =>
    useSignInHandoff(true, false),
  );
  expect(result.current.destination).toBeNull();
  expect(mockChallenges.refresh).not.toHaveBeenCalled();
  mockIdentity.deletionStatus = 'pending';
  mockRepository.accountId = 'owner-a';
  await rerender({});
  expect(result.current.destination).toBeNull();
  expect(mockChallenges.refresh).not.toHaveBeenCalled();
});
