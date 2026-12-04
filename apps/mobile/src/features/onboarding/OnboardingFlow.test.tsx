import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { OnboardingFlow } from './OnboardingFlow';
import { onboardingStorageKey } from './OnboardingProvider';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('../../platform/motion/motion', () => ({
  useReduceMotion: () => true,
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  Redirect: ({ href }: { href: string }) => {
    const { Text: MockText } =
      jest.requireActual<typeof import('react-native')>('react-native');
    return <MockText>{`redirect:${href}`}</MockText>;
  },
}));

function storageWith(saved?: object) {
  const data = new Map<string, string>();
  if (saved) data.set(onboardingStorageKey, JSON.stringify(saved));
  return {
    getItem: (key: string) => Promise.resolve(data.get(key) ?? null),
    setItem: (key: string, value: string) => {
      data.set(key, value);
      return Promise.resolve();
    },
  };
}

it('opens on Hey with no Back button, and a tap anywhere moves on', async () => {
  await render(<OnboardingFlow storage={storageWith()} />);
  expect(await screen.findByRole('header', { name: 'Hey' })).toBeTruthy();
  expect(screen.getByText('tap to continue')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /back/i })).toBeNull();

  await fireEvent.press(
    screen.getByRole('button', { name: 'Hey. Tap to continue' }),
  );
  expect(
    await screen.findByRole('header', { name: /say nothing\?$/ }),
  ).toBeTruthy();
});

it('draws a placeholder for a step not built yet that only moves on', async () => {
  await render(
    <OnboardingFlow storage={storageWith({ step: 'letter', answers: {} })} />,
  );
  expect(await screen.findByText('Not built yet (JG 40)')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByText('Step “committed”')).toBeTruthy();
});

it('enters the app from a finished flow through the Terms, not Welcome', async () => {
  const onEnter = jest.fn();
  await render(
    <OnboardingFlow
      storage={storageWith({ step: 'plan', answers: {}, completed: true })}
      onEnter={onEnter}
    />,
  );
  expect(await screen.findByText('redirect:/acceptance')).toBeTruthy();
  expect(onEnter).toHaveBeenCalled();
  expect(screen.queryByText('redirect:/welcome')).toBeNull();
  expect(screen.queryByText('Hey')).toBeNull();
});

it.each([
  ['a finished flow', { step: 'plan', completed: true }],
  ['a flow left on a question', { step: 'age' }],
  ['a fresh installation', undefined],
])('reopens %s on JG 4 and keeps its saved answers', async (_name, saved) => {
  const answers = saved ? { name: 'Sam', ageRange: '25-34' } : {};
  const storage = storageWith(saved && { ...saved, answers });
  await render(<OnboardingFlow storage={storage} openAt="welcome" />);
  expect(
    await screen.findByRole('header', { name: 'Welcome to JustGO' }),
  ).toBeTruthy();
  expect(screen.queryByText('redirect:/acceptance')).toBeNull();
  await waitFor(async () =>
    expect(
      JSON.parse((await storage.getItem(onboardingStorageKey)) ?? '{}'),
    ).toEqual({ step: 'welcome', answers, completed: false }),
  );
});
