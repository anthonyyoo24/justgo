import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { type PropsWithChildren } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { SettingsAppearanceRow } from './SettingsAppearanceRow';
import { MotionContext } from '../../platform/motion/motion';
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
afterEach(() => jest.restoreAllMocks());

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
function mount(storage: AppearanceStorage, reduceMotion = false) {
  function wrapper({ children }: PropsWithChildren) {
    return (
      <MotionContext.Provider
        value={{
          reduceMotion,
          systemReduced: false,
          loading: false,
          saving: false,
          error: null,
          setReduced: async () => {},
        }}
      >
        <AppearancePreferencesProvider storage={storage}>
          {children}
        </AppearancePreferencesProvider>
      </MotionContext.Provider>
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

// Anthony asked for the Appearance pill to slide like the Settings switches.
describe('the chosen pill', () => {
  // Light is measured narrower; both segments take Dark's 64 points.
  async function measure(screen: Awaited<ReturnType<typeof mount>>) {
    const layouts = {
      Light: { x: 4, y: 4, width: 60, height: 28 },
      Dark: { x: 66, y: 4, width: 64, height: 28 },
    };
    for (const [name, layout] of Object.entries(layouts))
      await fireEvent(screen.getByRole('radio', { name }), 'layout', {
        nativeEvent: { layout },
      });
  }
  const pill = (screen: Awaited<ReturnType<typeof mount>>) => {
    const style = StyleSheet.flatten(
      screen.getByTestId('appearance-selection').props.style,
    );
    return {
      x: style.transform[0].translateX,
      width: style.width,
      color: style.backgroundColor,
    };
  };
  const ready = async (screen: Awaited<ReturnType<typeof mount>>) =>
    waitFor(() =>
      expect(screen.getByRole('radio', { name: 'Light' })).toBeEnabled(),
    );

  it('slides from Dark to Light over the switches’ 200 ms ease', async () => {
    const start = jest.fn();
    const timing = jest
      .spyOn(Animated, 'timing')
      .mockReturnValue({ start, stop: jest.fn(), reset: jest.fn() });
    const screen = await mount(memory('dark'));
    await ready(screen);
    await measure(screen);
    expect(pill(screen)).toEqual({ x: 66, width: 64, color: '#142F46' });
    // The pill replaces the chosen segment's own fill, and both segments
    // share one width.
    for (const name of ['Light', 'Dark']) {
      const style = StyleSheet.flatten(
        screen.getByRole('radio', { name }).props.style,
      );
      expect(style.backgroundColor).toBeUndefined();
      expect(style.minWidth).toBe(64);
    }
    expect(timing).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('radio', { name: 'Light' }));
    await waitFor(() => expect(checked(screen, 'Light')).toBe(true));
    expect(checked(screen, 'Dark')).toBe(false);
    expect(timing).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledTimes(1);
    const [progress, config] = timing.mock.calls[0]!;
    expect(config).toMatchObject({
      toValue: 0,
      duration: 200,
      isInteraction: false,
    });
    await act(() => (progress as Animated.Value).setValue(0.5));
    expect(pill(screen).x).toBe(35);
    await act(() => (progress as Animated.Value).setValue(0));
    expect(pill(screen).x).toBe(4);

    await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
    await waitFor(() => expect(checked(screen, 'Dark')).toBe(true));
    expect(timing).toHaveBeenCalledTimes(2);
    expect(timing.mock.calls[1]![0]).toBe(progress);
    expect(timing.mock.calls[1]![1].toValue).toBe(1);
  });

  it('jumps straight to the new choice with Reduce Motion on', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    const screen = await mount(memory('dark'), true);
    await ready(screen);
    await measure(screen);
    expect(pill(screen).x).toBe(66);
    await fireEvent.press(screen.getByRole('radio', { name: 'Light' }));
    await waitFor(() => expect(checked(screen, 'Light')).toBe(true));
    expect(pill(screen).x).toBe(4);
    expect(timing).not.toHaveBeenCalled();
  });
});
