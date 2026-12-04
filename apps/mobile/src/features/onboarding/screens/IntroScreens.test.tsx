import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { OnboardingFlow } from '../OnboardingFlow';
import {
  onboardingStorageKey,
  parseOnboardingState,
} from '../OnboardingProvider';

const mockPush = jest.fn();

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('../../../platform/motion/motion', () => ({
  useReduceMotion: () => true,
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    const { Text: MockText } =
      jest.requireActual<typeof import('react-native')>('react-native');
    return <MockText>{`redirect:${href}`}</MockText>;
  },
  useRouter: () => ({ push: mockPush }),
}));

beforeEach(() => mockPush.mockClear());

function memoryStorage(step: string) {
  const data = new Map<string, string>([
    [onboardingStorageKey, JSON.stringify({ step, answers: {} })],
  ]);
  return {
    storage: {
      getItem: (key: string) => Promise.resolve(data.get(key) ?? null),
      setItem: (key: string, value: string) => {
        data.set(key, value);
        return Promise.resolve();
      },
    },
    read: () => parseOnboardingState(data.get(onboardingStorageKey) ?? null),
  };
}

it('JG 2 tells the problem as drawn, and a tap anywhere moves to JG 3', async () => {
  const { storage } = memoryStorage('problem');
  await render(<OnboardingFlow storage={storage} />);

  expect(
    await screen.findByRole('header', {
      name: 'Ever see someone you’d like to talk to, and say nothing?',
    }),
  ).toBeTruthy();
  expect(screen.getByText('say nothing')).toBeTruthy();
  expect(screen.getByText('You’re not alone.')).toBeTruthy();
  expect(
    screen.getByText('Your heart races, your mind goes blank,'),
  ).toBeTruthy();
  expect(
    screen.getByText(
      'and while you’re thinking of the perfect thing to say, they walk away, and the opportunity is lost.',
    ),
  ).toBeTruthy();
  expect(screen.getByText('tap to continue')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /back/i })).toBeNull();

  await fireEvent.press(
    screen.getByRole('button', { name: /^Ever see someone.*Tap to continue$/ }),
  );
  expect(
    await screen.findByRole('header', {
      name: 'JustGO helps you\nbuild courage',
    }),
  ).toBeTruthy();
});

it('JG 3 makes the promise as drawn, and a tap anywhere moves to JG 4', async () => {
  const { storage, read } = memoryStorage('promise');
  await render(<OnboardingFlow storage={storage} />);

  expect(
    await screen.findByRole('header', {
      name: 'JustGO helps you\nbuild courage',
    }),
  ).toBeTruthy();
  expect(screen.getByText('build courage')).toBeTruthy();
  expect(screen.getByText('It’s simple')).toBeTruthy();
  expect(screen.getByText('every day')).toBeTruthy();
  expect(
    screen.getByText('you choose a challenge and do one approach'),
  ).toBeTruthy();
  expect(screen.queryByRole('button', { name: /back/i })).toBeNull();

  await fireEvent.press(
    screen.getByRole('button', {
      name: 'JustGO helps you build courage. It’s simple: every day you choose a challenge and do one approach. Tap to continue',
    }),
  );
  expect(
    await screen.findByRole('header', { name: 'Welcome to JustGO' }),
  ).toBeTruthy();
  await waitFor(() => expect(read().step).toBe('welcome'));
});

it('JG 4 welcomes as drawn, with a stand-in for the photo, and Begin moves to the questions', async () => {
  const { storage, read } = memoryStorage('welcome');
  await render(<OnboardingFlow storage={storage} />);

  expect(
    await screen.findByRole('header', { name: 'Welcome to JustGO' }),
  ).toBeTruthy();
  expect(
    screen.getByText(
      'Build up your courage with one approach a day.\nBecome more confident and create an abundant dating life.',
    ),
  ).toBeTruthy();
  expect(screen.getByText('Ready to achieve your potential?')).toBeTruthy();
  expect(
    screen.getByTestId('welcome-photo-placeholder', {
      includeHiddenElements: true,
    }),
  ).toBeTruthy();
  // The fade is hidden with aria-hidden, which works on every platform. The native-only
  // hiding props reach the browser's <svg> as unknown attributes and leave it exposed.
  const fade = screen.getByTestId('welcome-fade', {
    includeHiddenElements: true,
  });
  expect(fade.props['aria-hidden']).toBe(true);
  expect(fade.props.accessibilityElementsHidden).toBeUndefined();
  expect(fade.props.importantForAccessibility).toBeUndefined();
  expect(screen.queryByText('tap to continue')).toBeNull();
  expect(screen.queryByRole('button', { name: /back/i })).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Begin' }));
  // JG 5 is another builder's screen, so this checks only that the flow left.
  await waitFor(() =>
    expect(
      screen.queryByRole('header', { name: 'Welcome to JustGO' }),
    ).toBeNull(),
  );
  await waitFor(() => expect(read().step).toBe('name'));
  expect(mockPush).not.toHaveBeenCalled();
});

it('JG 4 sends a returning user to sign-in and keeps the flow on Welcome', async () => {
  const { storage, read } = memoryStorage('welcome');
  await render(<OnboardingFlow storage={storage} />);

  await fireEvent.press(
    await screen.findByRole('button', { name: 'I already have an account' }),
  );
  expect(mockPush).toHaveBeenCalledWith('/account/sign-in');
  expect(read().step).toBe('welcome');
  expect(
    screen.getByRole('header', { name: 'Welcome to JustGO' }),
  ).toBeTruthy();
});
