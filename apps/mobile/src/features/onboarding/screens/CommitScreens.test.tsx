import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { loaderDuration } from '../components/LoaderScreen';
import { OnboardingFlow } from '../OnboardingFlow';
import { onboardingStorageKey } from '../OnboardingProvider';
import { buildDuration } from './BuildingScreen';

let mockReduceMotion = true;

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('../../../platform/motion/motion', () => ({
  useReduceMotion: () => mockReduceMotion,
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    const { Text: MockText } =
      jest.requireActual<typeof import('react-native')>('react-native');
    return <MockText>{`redirect:${href}`}</MockText>;
  },
}));

// 4 December 2026, noon on the phone's clock.
const today = new Date(2026, 11, 4, 12).getTime();
const now = () => today;

function storageWith(saved: object) {
  const data = new Map<string, string>();
  data.set(onboardingStorageKey, JSON.stringify(saved));
  return {
    data,
    getItem: (key: string) => Promise.resolve(data.get(key) ?? null),
    setItem: (key: string, value: string) => {
      data.set(key, value);
      return Promise.resolve();
    },
  };
}

const saved = (storage: ReturnType<typeof storageWith>) =>
  JSON.parse(storage.data.get(onboardingStorageKey) ?? '{}') as {
    step: string;
    answers: Record<string, unknown>;
    completed?: boolean;
  };

const reminders = {
  remind: true,
  slots: {
    morning: { on: false, time: { hour: 8, minute: 0 } },
    midday: { on: true, time: { hour: 12, minute: 30 } },
    evening: { on: true, time: { hour: 19, minute: 0 } },
  },
};

const answers = {
  name: 'Anthony',
  venues: { picks: ['park', 'cafe', 'campus'] },
  reminderTimes: reminders,
  commitment: 'extremely',
  practice: 'one-a-day',
};

const commitmentHeader =
  'How committed are you to improving this part of your life?';

beforeEach(() => {
  mockReduceMotion = true;
});

afterEach(() => {
  jest.useRealTimers();
});

it('asks how committed he is and repeats it on the practice question', async () => {
  const storage = storageWith({ step: 'commitment', answers: {} });
  await render(<OnboardingFlow storage={storage} now={now} />);
  expect(
    await screen.findByRole('header', { name: commitmentHeader }),
  ).toBeTruthy();
  const next = screen.getByRole('button', { name: 'Continue' });
  expect(next).toBeDisabled();
  await fireEvent.press(screen.getByRole('radio', { name: 'Very committed' }));
  await fireEvent.press(next);

  expect(
    await screen.findByRole('header', { name: 'How often can you practice?' }),
  ).toBeTruthy();
  expect(
    screen.getByText(
      'You said you’re very committed. You can change this any time.',
    ),
  ).toBeTruthy();
  // Only the paces that fit one challenge a day.
  expect(
    screen.getAllByRole('radio').map((radio) => radio.props.accessibilityLabel),
  ).toEqual(['A few times a week', '1 a day, Recommended']);
  await fireEvent.press(
    screen.getByRole('radio', { name: '1 a day, Recommended' }),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(
    await screen.findByRole('header', { name: 'Hey! It’s me' }),
  ).toBeTruthy();
  expect(saved(storage).answers).toMatchObject({
    commitment: 'very',
    practice: 'one-a-day',
  });
});

it('walks from the letter to the plan and finishes onboarding', async () => {
  const storage = storageWith({ step: 'letter', answers });
  await render(<OnboardingFlow storage={storage} now={now} />);
  expect(
    await screen.findByRole('header', { name: 'Hey! It’s me' }),
  ).toBeTruthy();
  expect(screen.getAllByText('Future Anthony')).toHaveLength(2);
  expect(screen.getByText('4 Dec 2026')).toBeTruthy();
  expect(
    screen.getByText(
      'You say hi without rehearsing it. You’ve made friends at the cafe, on campus and in the park because you committed to JustGO.',
    ),
  ).toBeTruthy();
  expect(
    screen.getByText('Give it one hello a day. I promise it’s worth it.'),
  ).toBeTruthy();

  jest.useFakeTimers();
  await fireEvent(
    screen.getByRole('button', { name: 'Hold to commit' }),
    'longPress',
  );
  expect(
    await screen.findByRole('header', { name: 'Your journey begins' }),
  ).toBeTruthy();
  expect(saved(storage).answers.committedOn).toBe('2026-12-04');

  await act(() => jest.advanceTimersByTime(loaderDuration));
  expect(
    await screen.findByRole('header', {
      name: 'Shuffling your deck, Anthony',
    }),
  ).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  expect(
    screen.getByText('Cafe, Campus and Park, easy ones first.'),
  ).toBeTruthy();
  // Reduce Motion: the ring stands at 100% with every line done.
  expect(
    screen.getByRole('progressbar', { name: 'Building your plan' }),
  ).toHaveAccessibilityValue({ now: 100 });
  expect(
    screen.getByLabelText('Picked 7 challenges for week one, done'),
  ).toBeTruthy();
  expect(
    screen.getByLabelText('Set your reminder for 12:30 PM, done'),
  ).toBeTruthy();
  expect(screen.getByLabelText('Saving your letter, done')).toBeTruthy();

  await act(() => jest.advanceTimersByTime(loaderDuration));
  expect(
    await screen.findByRole('header', {
      name: 'Anthony, you’ll have a consistent approaching habit by',
    }),
  ).toBeTruthy();
  // 60 days after 4 December 2026.
  expect(screen.getByText('February 2, 2027')).toBeTruthy();
  expect(
    screen.getByLabelText('Your places: Cafe, Campus and Park'),
  ).toBeTruthy();
  expect(screen.getByLabelText(/^Start with: .+, for The /)).toBeTruthy();
  expect(screen.queryByText('Each day')).toBeNull();
  expect(screen.getByLabelText('30 hellos in your first month')).toBeTruthy();
  expect(
    screen.getByLabelText(
      'A challenge a day, for your places. Swipe to pick one for the cafe, campus or park.',
    ),
  ).toBeTruthy();

  // Back skips the two steps that only move on by themselves.
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(
    await screen.findByRole('header', { name: 'Hey! It’s me' }),
  ).toBeTruthy();
  await fireEvent(
    screen.getByRole('button', { name: 'Hold to commit' }),
    'accessibilityAction',
    { nativeEvent: { actionName: 'activate' } },
  );
  expect(
    await screen.findByRole('header', { name: 'Your journey begins' }),
  ).toBeTruthy();
  await act(() => jest.advanceTimersByTime(loaderDuration));
  await act(() => jest.advanceTimersByTime(loaderDuration));
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Start my plan' }),
  );
  expect(await screen.findByText('redirect:/welcome')).toBeTruthy();
  expect(saved(storage).completed).toBe(true);
});

// The boards set these lines at `line-height:1`, so their glyphs sit where
// the board draws them, not lower in a looser natural line, at any text size.
it.each([
  ['Your journey begins', 'committed'],
  ['Your places', 'plan'],
  ['Start with', 'plan'],
])('sets “%s” on the %s screen one line high', async (text, step) => {
  await render(
    <OnboardingFlow storage={storageWith({ step, answers })} now={now} />,
  );
  const style = StyleSheet.flatten((await screen.findByText(text)).props.style);
  expect(style.lineHeight).toBe(style.fontSize);
});

it('does not commit when he lets go early', async () => {
  const storage = storageWith({ step: 'letter', answers: {} });
  await render(<OnboardingFlow storage={storage} now={now} />);
  const hold = await screen.findByRole('button', { name: 'Hold to commit' });
  // No name or venues: the letter still reads.
  expect(screen.getAllByText('Future you')).toHaveLength(2);
  await fireEvent(hold, 'pressIn');
  await fireEvent(hold, 'pressOut');
  expect(screen.getByRole('header', { name: 'Hey! It’s me' })).toBeTruthy();
  expect(saved(storage).answers.committedOn).toBeUndefined();
});

it('counts the ring up and moves on by itself with motion on', async () => {
  mockReduceMotion = false;
  jest.useFakeTimers();
  const storage = storageWith({
    step: 'building',
    answers: {
      practice: 'few-a-week',
      reminderTimes: { ...reminders, remind: false },
    },
  });
  await render(<OnboardingFlow storage={storage} now={now} />);
  expect(
    await screen.findByRole('header', { name: 'Shuffling your deck' }),
  ).toBeTruthy();
  expect(screen.getByText('Easy ones first.')).toBeTruthy();
  // Not now in JG 37: no reminder line.
  expect(screen.queryByText(/Set your reminder/)).toBeNull();
  expect(screen.getByText('Picked 3 challenges for week one')).toBeTruthy();
  const ring = () =>
    screen.getByRole('progressbar', { name: 'Building your plan' });
  expect(ring()).toHaveAccessibilityValue({ min: 0, max: 100, now: 0 });
  // aria values, which React Native Web also reads, unlike accessibilityValue.
  expect(ring().props).toMatchObject({
    'aria-valuemin': 0,
    'aria-valuemax': 100,
    'aria-valuenow': 0,
  });

  await act(() => jest.advanceTimersByTime(buildDuration / 2));
  const midway = ring().props as { 'aria-valuenow': number };
  expect(midway['aria-valuenow']).toBeGreaterThan(0);
  expect(midway['aria-valuenow']).toBeLessThan(100);
  expect(ring()).toHaveAccessibilityValue({ now: midway['aria-valuenow'] });

  await act(() => jest.advanceTimersByTime(buildDuration / 2));
  expect(ring()).toHaveAccessibilityValue({ now: 100 });
  expect(ring().props).toMatchObject({ 'aria-valuenow': 100 });
  expect(screen.getByLabelText('Saving your letter, done')).toBeTruthy();

  await act(() => jest.advanceTimersByTime(1000));
  const title = await screen.findByRole('header', {
    name: 'You’ll have a consistent approaching habit by',
  });
  // The board balances the title's lines.
  expect(title.props.lineBreakStrategyIOS).toBe('push-out');
  expect(screen.getByLabelText('12 hellos in your first month')).toBeTruthy();
  expect(screen.getByLabelText('Your places: Anywhere')).toBeTruthy();
});
