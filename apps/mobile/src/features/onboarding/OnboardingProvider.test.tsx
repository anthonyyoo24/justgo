import { Pressable, Text } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import {
  OnboardingProvider,
  onboardingStorageKey,
  parseOnboardingState,
  useOnboarding,
  type OnboardingStorage,
} from './OnboardingProvider';

function memoryStorage(saved?: object) {
  const data = new Map<string, string>();
  if (saved) data.set(onboardingStorageKey, JSON.stringify(saved));
  const storage = {
    getItem: jest.fn((key: string) => Promise.resolve(data.get(key) ?? null)),
    setItem: jest.fn((key: string, value: string) => {
      data.set(key, value);
      return Promise.resolve();
    }),
  };
  const read = () =>
    parseOnboardingState(data.get(onboardingStorageKey) ?? null);
  return { storage, read };
}

function Probe() {
  const flow = useOnboarding();
  return (
    <>
      <Text>{`step:${flow.step}`}</Text>
      <Text>{`name:${flow.answers.name ?? ''}`}</Text>
      <Text>{`completed:${String(flow.completed)}`}</Text>
      <Pressable accessibilityRole="button" onPress={flow.next}>
        <Text>Next</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          flow.next();
          flow.next();
        }}
      >
        <Text>Double tap</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={flow.back}>
        <Text>Back</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => flow.answer('name', 'Sam')}
      >
        <Text>Answer</Text>
      </Pressable>
    </>
  );
}

const show = async (storage: OnboardingStorage) =>
  await render(
    <OnboardingProvider storage={storage}>
      <Probe />
    </OnboardingProvider>,
  );

it('resumes on the saved step with its answers after a kill', async () => {
  const { storage, read } = memoryStorage();
  const first = await show(storage);
  await fireEvent.press(await screen.findByText('Next'));
  await fireEvent.press(screen.getByText('Next'));
  await fireEvent.press(screen.getByText('Next'));
  await fireEvent.press(screen.getByText('Next'));
  await fireEvent.press(screen.getByText('Answer'));
  await waitFor(() => expect(read().answers.name).toBe('Sam'));
  await first.unmount();

  await show(storage);
  expect(await screen.findByText('step:name')).toBeTruthy();
  expect(screen.getByText('name:Sam')).toBeTruthy();
});

it('moves once for a double tap on the same step', async () => {
  const { storage } = memoryStorage();
  await show(storage);
  await fireEvent.press(await screen.findByText('Double tap'));
  expect(screen.getByText('step:problem')).toBeTruthy();
});

it('saves changes in order, one write at a time', async () => {
  const { storage, read } = memoryStorage();
  const writes: (() => void)[] = [];
  const write = storage.setItem.getMockImplementation();
  storage.setItem.mockImplementation(
    (key: string, value: string) =>
      new Promise<void>((resolve) => {
        writes.push(() => {
          void write?.(key, value);
          resolve();
        });
      }),
  );
  await show(storage);
  await fireEvent.press(await screen.findByText('Next'));
  await fireEvent.press(screen.getByText('Next'));
  expect(screen.getByText('step:promise')).toBeTruthy();
  await waitFor(() => expect(writes).toHaveLength(1));

  await act(async () => writes.shift()?.());
  await waitFor(() => expect(writes).toHaveLength(1));
  await act(async () => writes.shift()?.());
  expect(storage.setItem).toHaveBeenCalledTimes(2);
  expect(read().step).toBe('promise');
});

it('keeps going after a failed save and saves the next change', async () => {
  const { storage, read } = memoryStorage();
  storage.setItem.mockImplementationOnce(() =>
    Promise.reject(new Error('disk full')),
  );
  await show(storage);
  await fireEvent.press(await screen.findByText('Next'));
  expect(screen.getByText('step:problem')).toBeTruthy();
  await waitFor(() => expect(storage.setItem).toHaveBeenCalledTimes(1));

  await fireEvent.press(screen.getByText('Next'));
  await waitFor(() => expect(read().step).toBe('promise'));
});

it('starts over on an unreadable save and completes after the last step', async () => {
  expect(parseOnboardingState('{not json').step).toBe('hey');
  const { storage, read } = memoryStorage({ step: 'plan', answers: {} });
  await show(storage);
  expect(await screen.findByText('step:plan')).toBeTruthy();
  await fireEvent.press(screen.getByText('Back'));
  // Back skips the JG 41 and JG 42 steps, which would only move on again.
  expect(screen.getByText('step:letter')).toBeTruthy();
  await fireEvent.press(screen.getByText('Next'));
  await fireEvent.press(screen.getByText('Next'));
  await fireEvent.press(screen.getByText('Next'));
  await fireEvent.press(screen.getByText('Next'));
  expect(screen.getByText('completed:true')).toBeTruthy();
  await waitFor(() => expect(read().completed).toBe(true));
});
