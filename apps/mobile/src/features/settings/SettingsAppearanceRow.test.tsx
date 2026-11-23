import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { type PropsWithChildren } from 'react';
import { StyleSheet } from 'react-native';
import { SettingsAppearanceRow } from './SettingsAppearanceRow';
import {
  AppearancePreferencesProvider,
  appearancePreferenceKey,
  type AppearanceStorage,
} from '../../platform/appearance/AppearancePreferencesProvider';

const mockFeedback = jest.fn();
jest.mock('../../platform/haptics/haptics', () => ({
  useHapticFeedback: () => mockFeedback,
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
}));

beforeEach(() => mockFeedback.mockClear());

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
function memory(initial: string | null = null) {
  let value = initial;
  return {
    getItem: jest.fn(async () => value),
    setItem: jest.fn(async (_key: string, next: string) => {
      value = next;
    }),
  };
}
function mount(storage: AppearanceStorage) {
  function wrapper({ children }: PropsWithChildren) {
    return (
      <AppearancePreferencesProvider storage={storage}>
        {children}
      </AppearancePreferencesProvider>
    );
  }
  return render(<SettingsAppearanceRow />, { wrapper });
}
const checked = (screen: Awaited<ReturnType<typeof mount>>, name: string) =>
  screen.getByRole('radio', { name }).props.accessibilityState.checked;

it('shows navy as the choice when nothing is saved', async () => {
  const screen = await mount(memory());
  await waitFor(() =>
    expect(screen.getByRole('radio', { name: 'Light' })).toBeEnabled(),
  );
  // A radio group stays non-accessible so each radio stays its own element.
  expect(screen.getByLabelText('Appearance')).toHaveProp(
    'accessibilityRole',
    'radiogroup',
  );
  expect(checked(screen, 'Dark')).toBe(true);
  expect(checked(screen, 'Light')).toBe(false);
});

it('saves Light, keeps it after a remount, and switches back to Dark', async () => {
  const storage = memory();
  const first = await mount(storage);
  await waitFor(() =>
    expect(first.getByRole('radio', { name: 'Light' })).toBeEnabled(),
  );
  await fireEvent.press(first.getByRole('radio', { name: 'Light' }));
  await waitFor(() => expect(checked(first, 'Light')).toBe(true));
  expect(storage.setItem).toHaveBeenCalledWith(
    appearancePreferenceKey,
    'light',
  );
  expect(mockFeedback).toHaveBeenCalledWith('selection');
  await first.unmount();

  const second = await mount(storage);
  await waitFor(() => expect(checked(second, 'Light')).toBe(true));
  await waitFor(() =>
    expect(second.getByRole('radio', { name: 'Dark' })).toBeEnabled(),
  );
  await fireEvent.press(second.getByRole('radio', { name: 'Dark' }));
  await waitFor(() => expect(checked(second, 'Dark')).toBe(true));
  expect(storage.setItem).toHaveBeenLastCalledWith(
    appearancePreferenceKey,
    'dark',
  );
});

it('ignores a tap on the current choice', async () => {
  const storage = memory('dark');
  const screen = await mount(storage);
  await waitFor(() =>
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeEnabled(),
  );
  await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
  expect(storage.setItem).not.toHaveBeenCalled();
  expect(mockFeedback).not.toHaveBeenCalled();
});

it('stays disabled until the saved theme loads', async () => {
  const read = deferred<string | null>();
  const storage = { getItem: jest.fn(() => read.promise), setItem: jest.fn() };
  const screen = await mount(storage);
  expect(screen.getByRole('radio', { name: 'Light' })).toBeDisabled();
  expect(screen.getByRole('radio', { name: 'Dark' })).toBeDisabled();
  await act(async () => read.resolve('light'));
  expect(screen.getByRole('radio', { name: 'Dark' })).toBeEnabled();
  expect(checked(screen, 'Light')).toBe(true);
});

it('keeps the old choice and announces a failed save', async () => {
  const storage = memory();
  storage.setItem.mockRejectedValueOnce(new Error('full'));
  const screen = await mount(storage);
  await waitFor(() =>
    expect(screen.getByRole('radio', { name: 'Light' })).toBeEnabled(),
  );
  await fireEvent.press(screen.getByRole('radio', { name: 'Light' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Your theme couldn’t save. Please try again.',
  );
  expect(checked(screen, 'Dark')).toBe(true);
});

// Boards S1 and S1C draw the chosen segment navy with a cream label.
it.each(['dark', 'light'] as const)(
  'draws the chosen %s segment navy with a cream label',
  async (appearance) => {
    const screen = await mount(memory(appearance));
    const name = appearance === 'light' ? 'Light' : 'Dark';
    await waitFor(() => expect(checked(screen, name)).toBe(true));
    const radio = screen.getByRole('radio', { name });
    expect(StyleSheet.flatten(radio.props.style).backgroundColor).toBe(
      '#142F46',
    );
    expect(StyleSheet.flatten(screen.getByText(name).props.style).color).toBe(
      '#F9EFE8',
    );
  },
);
