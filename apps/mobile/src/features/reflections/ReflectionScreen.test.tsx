import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { ReflectionScreen } from './ReflectionScreen';
import {
  memoryLocalJournal,
  memoryJournalBackend,
} from '../../../test-support/local-journal';
import { AccountRepository } from '../../data/activity/repository';
import {
  MemoryStorage,
  card,
  deferred,
  input,
  owner,
  today,
  uuid,
  zone,
} from '../../../test-support/journal';
let mockRepository: AccountRepository | null;
let storage: MemoryStorage;
let mockId: string | undefined;
let mockSource: string | undefined;
let mockSuccessId: string | null;
const mockRouter = { dismissTo: jest.fn(), back: jest.fn() };
const mockChallenges = {
  dismissSuccess: jest.fn(),
  getSnapshot: () => ({
    success: mockSuccessId ? { id: mockSuccessId } : null,
  }),
};
const mockActivity = { getRepository: () => mockRepository };
const mockFeedback = jest.fn();
jest.mock('../../platform/haptics/haptics', () => ({
  useHapticFeedback: () => mockFeedback,
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => '20000000-0000-4000-8000-000000000002',
}));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ attemptId: mockId, source: mockSource }),
  useRouter: () => mockRouter,
}));
jest.mock('../../app-support/providers/AppProvider', () => ({
  useRuntime: () => ({
    challenges: mockChallenges,
    activity: mockActivity,
  }),
  useJournal: () => mockRepository,
}));
beforeEach(async () => {
  mockFeedback.mockClear();
  storage = new MemoryStorage();
  mockRepository = new AccountRepository({
    accountId: owner,
    storage,
    localJournal: memoryLocalJournal(owner, storage),
    today,
    timeZone: zone,
  });
  mockRepository.setEnvironment({ active: true, online: false });
  await mockRepository.complete(input(), card);
  mockId = uuid(1);
  mockSource = undefined;
  mockSuccessId = uuid(1);
  mockChallenges.dismissSuccess.mockReset();
  mockRouter.dismissTo.mockReset();
  mockRouter.back.mockReset();
});
afterEach(() => {
  mockRepository?.dispose();
  jest.useRealTimers();
});
it('plays selection feedback only for a user change, without sending feeling or reflection data', async () => {
  const screen = await render(<ReflectionScreen />);
  expect(mockFeedback).not.toHaveBeenCalled();
  await fireEvent.press(
    screen.getByRole('radio', { name: 'A little bit better' }),
  );
  expect(mockFeedback.mock.calls).toEqual([['selection']]);
  await fireEvent.press(
    screen.getByRole('radio', { name: 'A little bit better' }),
  );
  expect(mockFeedback.mock.calls).toEqual([['selection'], ['selection']]);
  await fireEvent.changeText(
    screen.getByLabelText('Your reflection'),
    'Disposable test note',
  );
  expect(mockFeedback).toHaveBeenCalledTimes(2);
});
it('taps success once a saved reflection reaches the phone', async () => {
  const screen = await render(<ReflectionScreen />);
  await fireEvent.press(screen.getByRole('radio', { name: 'A lot better' }));
  await fireEvent.press(
    screen.getByRole('button', { name: 'Save Reflection' }),
  );
  await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledTimes(1));
  expect(mockFeedback.mock.calls).toEqual([['selection'], ['success']]);
});
it('replaces the missing-activity message with a working editor after a slow journal read', async () => {
  const raw = storage.values.get(`justgo:v1:${owner}:journal`)!;
  mockRepository!.dispose();
  const read = deferred<string | null>();
  const getItem = storage.getItem.bind(storage);
  jest
    .spyOn(storage, 'getItem')
    .mockImplementation((key) =>
      key === `justgo:v1:${owner}:journal` ? read.promise : getItem(key),
    );
  mockRepository = new AccountRepository({
    accountId: owner,
    storage,
    localJournal: memoryLocalJournal(owner, storage),
    today,
    timeZone: zone,
  });
  mockRepository.setEnvironment({ active: true, online: false });
  const hydration = mockRepository.hydrate();
  const screen = await render(<ReflectionScreen />);
  expect(
    screen.getByText(
      'Open a completed opener or approach to add or edit its reflection.',
    ),
  ).toBeTruthy();
  await act(async () => {
    read.resolve(raw);
    await hydration;
  });
  expect(
    screen.queryByText(
      'Open a completed opener or approach to add or edit its reflection.',
    ),
  ).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'A lot better' }));
  await fireEvent.press(
    screen.getByRole('button', { name: 'Save Reflection' }),
  );
  await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledTimes(1));
  expect(mockRepository.getAttempt(uuid(1))?.reflection?.feeling).toBe(
    'a_lot_better',
  );
});
it('asks about the opener for a completed opener and about the approach for a logged one', async () => {
  const screen = await render(<ReflectionScreen />);
  expect(screen.getByText('Compared to before the opener.')).toBeTruthy();
  await screen.unmount();
  const read = mockRepository!.getAttempt.bind(mockRepository);
  // A logged approach carries no challengeId once openers become optional.
  jest.spyOn(mockRepository!, 'getAttempt').mockImplementation((id) => {
    const attempt = read(id);
    return attempt && { ...attempt, challengeId: undefined as never };
  });
  const logged = await render(<ReflectionScreen />);
  expect(logged.getByText('Compared to before the approach.')).toBeTruthy();
  expect(logged.getByRole('header', { name: 'How do you feel?' })).toBeTruthy();
});
it('opens a local reflection immediately and saves without HTTP gating', async () => {
  const screen = await render(<ReflectionScreen />);
  expect(screen.getByRole('button', { name: 'Skip' })).toBeEnabled();
  await fireEvent.press(screen.getByRole('radio', { name: 'A lot better' }));
  await fireEvent.press(
    screen.getByRole('button', { name: 'Save Reflection' }),
  );
  await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledTimes(1));
  expect(screen.getByText('How do you feel?')).toBeTruthy();
  expect(mockRepository?.getAttempt(uuid(1))?.reflection?.feeling).toBe(
    'a_lot_better',
  );
  expect(mockChallenges.dismissSuccess).toHaveBeenCalledTimes(1);
});
it('skips only through the bottom action without writing an empty reflection', async () => {
  const submit = jest.spyOn(mockRepository!, 'submitReflection');
  const screen = await render(<ReflectionScreen />);
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Close reflection' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
  expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)');
  expect(mockChallenges.dismissSuccess).toHaveBeenCalledTimes(1);
  expect(submit).not.toHaveBeenCalled();
  expect(mockRepository?.getAttempt(uuid(1))?.reflection).toBeNull();
});
it.each(['progress', 'recovery'])(
  'keeps a different completion flow when saving an older reflection from %s',
  async (source) => {
    mockSource = source;
    mockSuccessId = uuid(99);
    await mockRepository!.complete(input(99), card);
    await mockRepository!.setFlowAttempt(uuid(99));
    const screen = await render(<ReflectionScreen />);
    await fireEvent.changeText(
      screen.getByLabelText('Your reflection'),
      'Reviewed old reflection',
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Save Reflection' }),
    );
    if (source === 'progress')
      await waitFor(() =>
        expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/progress'),
      );
    else {
      await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
      expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    }
    expect(mockChallenges.dismissSuccess).not.toHaveBeenCalled();
    expect(mockRepository!.store.getState().flowAttemptId).toBe(uuid(99));
  },
);
it('shows slow local-save feedback, coalesces taps and retains newer typing', async () => {
  jest.useFakeTimers();
  const screen = await render(<ReflectionScreen />);
  await fireEvent.changeText(screen.getByLabelText('Your reflection'), 'First');
  const block = deferred<void>();
  memoryJournalBackend(storage).beforeCommit = () => block.promise;
  await fireEvent.press(
    screen.getByRole('button', { name: 'Save Reflection' }),
  );
  await fireEvent.press(
    screen.getByRole('button', { name: 'Save Reflection' }),
  );
  expect(screen.queryByText('Saving…')).toBeNull();
  expect(screen.queryByTestId('reflection-submit-spinner')).toBeNull();
  await act(async () => jest.advanceTimersByTimeAsync(199));
  expect(screen.queryByTestId('reflection-submit-spinner')).toBeNull();
  await act(async () => jest.advanceTimersByTimeAsync(2));
  expect(
    screen.getByRole('button', { name: 'Saving reflection' }),
  ).toBeDisabled();
  expect(screen.getByTestId('reflection-submit-spinner')).toBeTruthy();
  expect(screen.queryByText('Save Reflection')).toBeNull();
  expect(screen.queryByText('Saving…')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Your reflection'), 'Newer');
  await act(async () => block.resolve());
  expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Your reflection').props.value).toBe('Newer');
  expect(screen.queryByText('Saving…')).toBeNull();
  expect(screen.queryByTestId('reflection-submit-spinner')).toBeNull();
});
it('cleans delayed feedback on unmount and fences late navigation', async () => {
  jest.useFakeTimers();
  const screen = await render(<ReflectionScreen />);
  await fireEvent.changeText(screen.getByLabelText('Your reflection'), 'First');
  const block = deferred<void>();
  memoryJournalBackend(storage).beforeCommit = () => block.promise;
  await fireEvent.press(
    screen.getByRole('button', { name: 'Save Reflection' }),
  );
  await screen.unmount();
  await act(async () => block.resolve());
  await act(async () => jest.advanceTimersByTimeAsync(201));
  expect(mockRouter.dismissTo).not.toHaveBeenCalled();
});
it('handles missing local activity without a server lookup', async () => {
  mockId = undefined;
  const screen = await render(<ReflectionScreen />);
  expect(
    screen.getByText(
      'Open a completed opener or approach to add or edit its reflection.',
    ),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to Home' }));
  expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)');
});
