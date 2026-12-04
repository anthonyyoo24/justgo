import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { OnboardingAnswers } from '../answers';
import { loaderDuration } from '../components/LoaderScreen';
import { OnboardingFlow } from '../OnboardingFlow';
import { onboardingStorageKey } from '../OnboardingProvider';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('../../../platform/motion/motion', () => ({
  useReduceMotion: () => true,
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('expo-router', () => ({ Redirect: () => null }));

/** A touch at `x`, `y` on the foil, which sits at page 36, 150. */
const touch = (x: number, y: number) => ({
  nativeEvent: { locationX: x, locationY: y, pageX: 36 + x, pageY: 150 + y },
});

function storageAt(step: string, answers: OnboardingAnswers = {}) {
  const data = new Map<string, string>([
    [onboardingStorageKey, JSON.stringify({ step, answers })],
  ]);
  return {
    getItem: (key: string) => Promise.resolve(data.get(key) ?? null),
    setItem: (key: string, value: string) => {
      data.set(key, value);
      return Promise.resolve();
    },
  };
}

/** Courage 15 is the lowest; the four average 38. */
const overthinker: OnboardingAnswers = {
  approachAnxiety: 9,
  groupComfort: 2,
  skillLevel: 'getting-there',
  attraction: 3,
};

afterEach(() => {
  jest.useRealTimers();
});

it('names him while analyzing, then both loaders move on by themselves', async () => {
  jest.useFakeTimers({ advanceTimers: true });
  await render(
    <OnboardingFlow storage={storageAt('analyzing', { name: ' Sam ' })} />,
  );
  expect(
    await screen.findByRole('header', { name: 'Analyzing your answers, Sam…' }),
  ).toBeTruthy();

  await act(() => jest.advanceTimersByTime(loaderDuration));
  expect(
    await screen.findByRole('header', {
      name: 'We generated your personalized score.',
    }),
  ).toBeTruthy();

  await act(() => jest.advanceTimersByTime(loaderDuration));
  expect(
    await screen.findByRole('button', { name: 'Scratch to reveal' }),
  ).toBeTruthy();
});

it('leaves the name out when JG 5 has none', async () => {
  await render(<OnboardingFlow storage={storageAt('analyzing')} />);
  expect(
    await screen.findByRole('header', { name: 'Analyzing your answers…' }),
  ).toBeTruthy();
});

it('keeps the score hidden and Continue shut until the foil is scratched off', async () => {
  await render(<OnboardingFlow storage={storageAt('scratch', overthinker)} />);
  const foil = await screen.findByRole('button', { name: 'Scratch to reveal' });
  const continueButton = screen.getByRole('button', { name: 'Continue' });
  expect(continueButton).toBeDisabled();
  expect(
    screen.queryByRole('header', { name: 'You’re The Overthinker' }),
  ).toBeNull();

  // One short stroke is not enough.
  await fireEvent(foil, 'responderGrant', touch(40, 40));
  await fireEvent(foil, 'responderMove', touch(80, 40));
  expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  expect(foil).toBeOnTheScreen();

  // Back and forth across the card.
  // Once half the foil is cleared it unmounts, so look it up before each move.
  scratching: for (let y = 15; y <= 540; y += 30) {
    for (let x = 10; x <= 318; x += 20) {
      const current = screen.queryByRole('button', {
        name: 'Scratch to reveal',
      });
      if (!current) break scratching;
      await fireEvent(current, 'responderMove', touch(x, y));
    }
  }
  expect(
    screen.queryByRole('button', { name: 'Scratch to reveal' }),
  ).toBeNull();
  expect(
    screen.getByRole('header', { name: 'You’re The Overthinker' }),
  ).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(
    await screen.findByLabelText('Approach score 38 out of 100'),
  ).toBeTruthy();
});

it('reveals the card at once for a screen reader', async () => {
  await render(<OnboardingFlow storage={storageAt('scratch', overthinker)} />);
  const foil = await screen.findByRole('button', { name: 'Scratch to reveal' });
  // aria-hidden hides the card on web too, where the native-only props do not.
  const cover = () =>
    screen.getByTestId('score-card-cover', { includeHiddenElements: true });
  expect(cover().props['aria-hidden']).toBe(true);
  await fireEvent(foil, 'accessibilityAction', {
    nativeEvent: { actionName: 'activate' },
  });
  expect(cover().props['aria-hidden']).toBe(false);
  expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
  expect(screen.getByLabelText('Approach score 38 out of 100')).toBeTruthy();
});

it('shows the score, the four dimensions with the lowest tagged, and the profile', async () => {
  await render(<OnboardingFlow storage={storageAt('score', overthinker)} />);
  expect(
    await screen.findByLabelText('Approach score 38 out of 100'),
  ).toBeTruthy();
  for (const label of [
    'Confidence, 42%',
    'Flirting, 45%',
    'Courage, lowest, 15%',
    'Initiative, 50%',
  ]) {
    expect(screen.getByLabelText(label)).toBeTruthy();
  }
  expect(
    screen.getByRole('header', { name: 'You’re The Overthinker' }),
  ).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(
    await screen.findByText(
      'When you bail on the approach, that doesn’t necessarily mean you lack courage',
    ),
  ).toBeTruthy();
});

it('still draws a score when the quiz answers are missing', async () => {
  await render(<OnboardingFlow storage={storageAt('score')} />);
  expect(
    await screen.findByLabelText('Approach score 50 out of 100'),
  ).toBeTruthy();
  expect(screen.getByLabelText('Confidence, lowest, 50%')).toBeTruthy();
});
