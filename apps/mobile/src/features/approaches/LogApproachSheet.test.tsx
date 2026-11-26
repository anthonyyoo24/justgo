import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { LogApproachSheet } from './LogApproachSheet';
import { AccountRepository } from '../../data/activity/repository';
import { progressMetrics } from '../../data/activity/progress/progress';
import { AppearanceContext } from '../../platform/appearance/appearance';
import { themes, type Appearance } from '../../theme/palettes';
import {
  MemoryStorage,
  card,
  input,
  owner,
  today,
  zone,
} from '../../../test-support/journal';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../test-support/svg'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
// Reduce Motion closes the sheet at once, so a save reaches Success at once.
jest.mock('../../platform/motion/motion', () => ({
  useReduceMotion: () => true,
}));
// Each new approach gets a new id, so a retry that rebuilt its input would
// show up as a different one.
let mockNextId = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () =>
    `20000000-0000-4000-8000-${String(++mockNextId).padStart(12, '0')}`,
}));
const mockRouter = { push: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
let mockRepository: AccountRepository;
jest.mock('../../app-support/providers/AppProvider', () => ({
  useActivityState: () => ({
    repository: mockRepository,
    state: mockRepository.store.getState(),
  }),
}));

const hidden = { includeHiddenElements: true };
const style = (node: { props: { style?: unknown } }) =>
  StyleSheet.flatten(node.props.style as never) ?? {};
const records = () =>
  Object.values(mockRepository.store.getState().journal.records);

beforeEach(() => {
  // Log it happens at 10:00 on the journal's today, in its zone.
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse(`${today}T14:00:00Z`));
  mockRouter.push.mockClear();
  mockRepository = new AccountRepository({
    accountId: owner,
    storage: new MemoryStorage(),
    today,
    timeZone: zone,
  });
  mockRepository.setEnvironment({ active: true, online: false });
});
afterEach(() => {
  mockRepository.dispose();
  jest.restoreAllMocks();
});

async function openSheet(appearance: Appearance = 'dark', onClose = jest.fn()) {
  const ui: ReactElement = (
    <AppearanceContext.Provider
      value={{
        ...themes[appearance],
        loading: false,
        saving: false,
        error: null,
        setAppearance: async () => {},
      }}
    >
      <LogApproachSheet onClose={onClose} />
    </AppearanceContext.Provider>
  );
  await render(ui);
  return onClose;
}
const logIt = () =>
  fireEvent.press(screen.getByRole('button', { name: 'Log it' }));
const words = () => screen.getByLabelText('How did you open?');

it('asks where and how, with the title and subtitle of the board', async () => {
  await openSheet();
  expect(
    screen.getByTestId('log-approach-sheet').props.accessibilityLabel,
  ).toBe('Log an approach');
  expect(
    screen.getByText('Did one on your own? It counts toward your streak.'),
  ).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Where?' })).toBeTruthy();
  expect(
    screen.getByRole('header', { name: 'How did you open?' }),
  ).toBeTruthy();
  expect(screen.getAllByRole('radio')).toHaveLength(7);
  expect(words().props.placeholder).toBe('Asked for a coffee recommendation');
  expect(words().props.maxLength).toBe(200);
});

it('starts on the place of the last completion', async () => {
  await mockRepository.complete(input(), card);
  await openSheet();
  expect(screen.getByTestId(`log-approach-venue-${card.venue}`)).toBeChecked();
  expect(
    screen
      .getAllByRole('radio')
      .filter((chip) => chip.props.accessibilityState?.checked),
  ).toHaveLength(1);
});

it('names each missing answer under its section without moving the sheet', async () => {
  await openSheet();
  expect(
    screen
      .getAllByRole('radio')
      .some((chip) => chip.props.accessibilityState?.checked),
  ).toBe(false);
  const venueNotice = screen.getByTestId('log-approach-venue-error', hidden);
  const wordsNotice = screen.getByTestId('log-approach-words-error', hidden);
  // The lines hold their space before they speak.
  expect(style(venueNotice).opacity).toBe(0);
  expect(style(wordsNotice).opacity).toBe(0);
  expect(screen.queryByRole('alert')).toBeNull();

  await logIt();
  expect(screen.getByText('Pick where you did it')).toBeTruthy();
  expect(screen.getByText('Write how you opened')).toBeTruthy();
  expect(style(screen.getByTestId('log-approach-venue-error')).opacity).toBe(1);
  expect(screen.getAllByRole('alert')).toHaveLength(2);
  expect(records()).toEqual([]);
  expect(mockRouter.push).not.toHaveBeenCalled();

  await fireEvent.changeText(words(), '   ');
  await logIt();
  expect(screen.getByText('Write how you opened')).toBeTruthy();
  await fireEvent.changeText(words(), 'Said hi');
  expect(screen.queryByText('Write how you opened')).toBeNull();
  await fireEvent.press(screen.getByTestId('log-approach-venue-park'));
  expect(screen.queryByText('Pick where you did it')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('saves the approach like a completion, closes and opens Success', async () => {
  const onClose = await openSheet();
  await fireEvent.press(screen.getByTestId('log-approach-venue-cafe'));
  await fireEvent.changeText(words(), '  Asked for a coffee recommendation ');
  await logIt();
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalled());
  const [saved] = records();
  expect(records()).toHaveLength(1);
  expect(saved!.attempt).toMatchObject({
    venue: 'cafe',
    instruction: 'Asked for a coffee recommendation',
    startedAt: `${today}T14:00:00.000Z`,
    startTimeZone: expect.any(String),
    activityDate: today,
  });
  expect(saved!.attempt).not.toHaveProperty('challengeId');
  expect(mockRepository.store.getState().flowAttemptId).toBe(saved!.attempt.id);
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/success',
    params: { attemptId: saved!.attempt.id },
  });
  expect(progressMetrics(mockRepository.store.getState()).totalReps).toBe(1);
});

it('keeps a failed save on the sheet and retries the same approach', async () => {
  const complete = jest
    .spyOn(mockRepository, 'complete')
    .mockRejectedValueOnce(new Error('disk full'));
  const onClose = await openSheet();
  await fireEvent.press(screen.getByTestId('log-approach-venue-gym'));
  await fireEvent.changeText(words(), 'Asked about the squat rack');
  await logIt();
  expect(
    await screen.findByText(
      'This approach could not be saved. Try Log it again.',
    ),
  ).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  // The first answers stay fixed, so the retry cannot log a second approach.
  expect(words().props.editable).toBe(false);
  await fireEvent.press(screen.getByTestId('log-approach-venue-park'));
  expect(screen.getByTestId('log-approach-venue-gym')).toBeChecked();

  await logIt();
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledTimes(1));
  expect(complete).toHaveBeenCalledTimes(2);
  expect(complete.mock.calls[1]![0]).toEqual(complete.mock.calls[0]![0]);
  expect(records()).toHaveLength(1);
  expect(mockRouter.push).toHaveBeenCalledTimes(1);
});

it.each(['dark', 'light'] as const)(
  'paints the field and the notices from the %s theme',
  async (appearance) => {
    await openSheet(appearance);
    const { sheetField, errorText } = themes[appearance].colors;
    expect(style(words())).toMatchObject({
      backgroundColor: sheetField.fill,
      borderColor: sheetField.border,
      color: sheetField.text,
      minHeight: 52,
      borderRadius: 16,
      borderWidth: 1.5,
    });
    expect(words().props.placeholderTextColor).toBe(sheetField.placeholder);
    await act(() => logIt());
    expect(style(screen.getByText('Pick where you did it')).color).toBe(
      errorText,
    );
  },
);
