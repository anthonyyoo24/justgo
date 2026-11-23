import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { type PropsWithChildren } from 'react';
import { Text } from 'react-native';
import { themes } from '../../theme/palettes';
import {
  AppearancePreferencesProvider,
  SavedAppearance,
  appearancePreferenceKey,
  type AppearanceStorage,
} from './AppearancePreferencesProvider';
import { useAppearancePreferences, useTheme } from './appearance';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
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
async function setup(storage: AppearanceStorage) {
  function wrapper({ children }: PropsWithChildren) {
    return (
      <AppearancePreferencesProvider storage={storage}>
        {children}
      </AppearancePreferencesProvider>
    );
  }
  const hook = await renderHook(() => useAppearancePreferences(), {
    wrapper,
  });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
}

it('keeps the key that drives write before launch', () => {
  expect(appearancePreferenceKey).toBe('justgo:appearance:v1');
});

it('gives navy outside the provider so fixtures still render', async () => {
  const { result } = await renderHook(() => useAppearancePreferences());
  expect(result.current).toMatchObject({
    appearance: 'dark',
    colors: themes.dark.colors,
    statusBar: 'light',
    keyboard: 'dark',
    loading: false,
  });
});

it('starts in navy with nothing saved and loads until storage answers', async () => {
  const read = deferred<string | null>();
  const storage = { getItem: jest.fn(() => read.promise), setItem: jest.fn() };
  const { result } = await renderHook(() => useAppearancePreferences(), {
    wrapper: ({ children }: PropsWithChildren) => (
      <AppearancePreferencesProvider storage={storage}>
        {children}
      </AppearancePreferencesProvider>
    ),
  });
  expect(result.current.loading).toBe(true);
  expect(result.current.appearance).toBe('dark');
  await act(async () => read.resolve(null));
  expect(result.current.loading).toBe(false);
  expect(result.current.appearance).toBe('dark');
  expect(storage.getItem).toHaveBeenCalledWith(appearancePreferenceKey);
});

it('applies a saved cream choice with dark status bar and light keyboard', async () => {
  const { result } = await setup(memory('light'));
  expect(result.current).toMatchObject({
    appearance: 'light',
    colors: themes.light.colors,
    statusBar: 'dark',
    keyboard: 'light',
    error: null,
  });
});

it.each(['true', 'Light', 'cream', ''])(
  'falls back to navy for the unknown saved value %p',
  async (value) => {
    const { result } = await setup(memory(value));
    expect(result.current.appearance).toBe('dark');
    expect(result.current.error).toBeNull();
  },
);

it('keeps navy and reports a load failure', async () => {
  const storage = {
    getItem: jest.fn(async () => {
      throw new Error('unreadable');
    }),
    setItem: jest.fn(),
  };
  const { result } = await setup(storage);
  expect(result.current.appearance).toBe('dark');
  expect(result.current.error).toBe(
    'Your theme couldn’t load. Try saving it again.',
  );
});

it('saves a choice and applies it only after the write succeeds', async () => {
  const storage = memory();
  const { result } = await setup(storage);
  const write = deferred<void>();
  storage.setItem.mockImplementationOnce(() => write.promise);
  let saving!: Promise<void>;
  await act(async () => {
    saving = result.current.setAppearance('light');
  });
  expect(result.current.saving).toBe(true);
  expect(result.current.appearance).toBe('dark');
  await act(async () => {
    write.resolve();
    await saving;
  });
  expect(storage.setItem).toHaveBeenCalledWith(
    appearancePreferenceKey,
    'light',
  );
  expect(result.current).toMatchObject({
    appearance: 'light',
    saving: false,
    error: null,
  });
});

it('keeps the old theme and reports a save failure', async () => {
  const storage = memory('light');
  const { result } = await setup(storage);
  storage.setItem.mockRejectedValueOnce(new Error('full'));
  await act(() => result.current.setAppearance('dark'));
  expect(result.current).toMatchObject({
    appearance: 'light',
    saving: false,
    error: 'Your theme couldn’t save. Please try again.',
  });
});

it('ignores a choice made before the saved theme loads', async () => {
  const read = deferred<string | null>();
  const storage = { getItem: jest.fn(() => read.promise), setItem: jest.fn() };
  const { result } = await renderHook(() => useAppearancePreferences(), {
    wrapper: ({ children }: PropsWithChildren) => (
      <AppearancePreferencesProvider storage={storage}>
        {children}
      </AppearancePreferencesProvider>
    ),
  });
  await act(() => result.current.setAppearance('light'));
  expect(storage.setItem).not.toHaveBeenCalled();
  await act(async () => read.resolve(null));
  expect(result.current.appearance).toBe('dark');
});

it('exposes the theme alone through useTheme', async () => {
  const storage = memory('light');
  const { result } = await renderHook(() => useTheme(), {
    wrapper: ({ children }: PropsWithChildren) => (
      <AppearancePreferencesProvider storage={storage}>
        {children}
      </AppearancePreferencesProvider>
    ),
  });
  await waitFor(() => expect(result.current.appearance).toBe('light'));
  expect(result.current.colors.background).toBe(themes.light.colors.background);
});

function ThemeName() {
  return <Text>{useTheme().appearance}</Text>;
}

it('shows nothing outside the provider until the saved theme is read', async () => {
  const read = deferred<string | null>();
  const storage = memory();
  storage.getItem.mockReturnValueOnce(read.promise);
  await render(
    <SavedAppearance storage={storage}>
      <ThemeName />
    </SavedAppearance>,
  );
  expect(screen.queryByText('light')).toBeNull();
  await act(async () => read.resolve('light'));
  expect(screen.getByText('light')).toBeTruthy();
  expect(storage.getItem).toHaveBeenCalledWith(appearancePreferenceKey);
  expect(storage.setItem).not.toHaveBeenCalled();
});

it('shows navy outside the provider when the saved theme cannot be read', async () => {
  const storage = memory();
  storage.getItem.mockRejectedValueOnce(new Error('Synthetic read failure'));
  await render(
    <SavedAppearance storage={storage}>
      <ThemeName />
    </SavedAppearance>,
  );
  expect(await screen.findByText('dark')).toBeTruthy();
});
