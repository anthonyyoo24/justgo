import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { OnboardingAnswers } from '../answers';
import type { StepId } from '../flow';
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

function memoryStorage(saved: { step: StepId; answers: OnboardingAnswers }) {
  const data = new Map([[onboardingStorageKey, JSON.stringify(saved)]]);
  return {
    data,
    getItem: (key: string) => Promise.resolve(data.get(key) ?? null),
    setItem: (key: string, value: string) => {
      data.set(key, value);
      return Promise.resolve();
    },
  };
}

function savedAnswers(storage: ReturnType<typeof memoryStorage>) {
  const raw = storage.data.get(onboardingStorageKey);
  return (JSON.parse(raw ?? '{}') as { answers: OnboardingAnswers }).answers;
}

async function open(step: StepId, answers: OnboardingAnswers = {}) {
  const storage = memoryStorage({ step, answers });
  await render(<OnboardingFlow storage={storage} />);
  return storage;
}

const continueButton = () => screen.getByRole('button', { name: 'Continue' });

it.each([
  ['recharge', 'How do you recharge?', 'recharge'],
  ['anxiety', 'How would you rate your approach anxiety?', 'approachAnxiety'],
  [
    'attraction',
    'How do you rate your ability to create attraction in a conversation?',
    'attraction',
  ],
  [
    'group',
    'How comfortable are you talking to a group of girls?',
    'groupComfort',
  ],
] as const)(
  'the %s slider saves the drawn 5, so Continue needs no drag',
  async (step, title, key) => {
    const storage = await open(step, { approachCount: '1-5' });
    expect(await screen.findByRole('header', { name: title })).toBeTruthy();
    expect(screen.getByText('Slide to choose your answer.')).toBeTruthy();
    const slider = screen.getByRole('adjustable', { name: title });
    expect(slider).toHaveAccessibilityValue({ min: 0, max: 10, now: 5 });
    expect(continueButton().props.accessibilityState).toMatchObject({
      disabled: false,
    });
    expect(savedAnswers(storage)[key]).toBe(5);
  },
);

const sliderGap = () =>
  StyleSheet.flatten(screen.getByTestId('onboarding-slider-box').props.style)
    .marginTop;

it.each([
  ['anxiety', 'How would you rate your approach anxiety?'],
  [
    'attraction',
    'How do you rate your ability to create attraction in a conversation?',
  ],
  ['group', 'How comfortable are you talking to a group of girls?'],
] as const)(
  'the %s slider draws compact at the board top of 315',
  async (step, title) => {
    await open(step, { approachCount: '1-5' });
    await screen.findByRole('header', { name: title });
    expect(screen.getByTestId('onboarding-slider-thumb')).toHaveStyle({
      width: 36,
      height: 22,
    });
    // A 47pt status bar moves the board's 315 to 312.
    const textEnd = screen.getByTestId('onboarding-slider-text-end');
    await fireEvent(textEnd, 'layout', {
      nativeEvent: { layout: { x: 36, y: 231, width: 318, height: 0 } },
    });
    expect(sliderGap()).toBe(81);
    // Large text that pushes the subtitle past 288 keeps a 24pt gap.
    await fireEvent(textEnd, 'layout', {
      nativeEvent: { layout: { x: 36, y: 300, width: 318, height: 0 } },
    });
    expect(sliderGap()).toBe(24);
  },
);

it('keeps JG 17 regular, 45pt under the subtitle', async () => {
  await open('recharge');
  await screen.findByRole('header', { name: 'How do you recharge?' });
  expect(screen.getByTestId('onboarding-slider-thumb')).toHaveStyle({
    width: 38,
    height: 24,
  });
  await fireEvent(screen.getByTestId('onboarding-slider-text-end'), 'layout', {
    nativeEvent: { layout: { x: 36, y: 200, width: 318, height: 0 } },
  });
  expect(sliderGap()).toBe(45);
});

it('moves from JG 17 to JG 18 and on to the nervous fact', async () => {
  await open('recharge');
  await screen.findByRole('header', { name: 'How do you recharge?' });
  await fireEvent.press(continueButton());
  await screen.findByRole('header', {
    name: 'How would you rate your approach anxiety?',
  });
  await fireEvent.press(continueButton());
  expect(
    await screen.findByText('Feeling nervous matters less than you think'),
  ).toBeTruthy();
});

it.each([
  [
    'approach-count',
    'How many women have you approached in your lifetime?',
    ['None yet', '1–5', '6–20', '21–50', '51–100', '100+'],
  ],
  [
    'approach-outcome',
    'When you approach women, how does it usually go?',
    [
      'She brushes me off right away',
      'She’s polite, but tries to wrap it up fast',
      'We keep talking, but it feels like an interview',
      'It’s fun, but stays friendly',
      'There’s clear attraction',
    ],
  ],
  [
    'conversation-length',
    'How long are your conversations on average?',
    [
      'Under 1 minute',
      '1–5 minutes',
      '5–15 minutes',
      '15–30 minutes',
      '30+ minutes',
    ],
  ],
  [
    'ask-often',
    'How often do you ask for her number?',
    ['Always', 'Sometimes', 'Rarely', 'Never'],
  ],
  [
    'contact',
    'How often do girls give you their contact info after you ask them?',
    ['Usually', 'Sometimes', 'Rarely', 'Never'],
  ],
  [
    'ask-when',
    'At what point in the conversation do you ask for her number?',
    [
      'Right after the opener',
      'After a little bit of small talk',
      'After a longer conversation',
    ],
  ],
  [
    'after-number',
    'How does it usually go after you get her number?',
    [
      'I don’t end up texting',
      'She doesn’t reply',
      'She responds a few times, then stops',
      'We have a lengthy text exchange that leads nowhere',
      'I can usually get her on a date',
    ],
  ],
  [
    'skills',
    'How would you rate your skills with women overall?',
    ['Just starting out', 'Getting there', 'Pretty good', 'Advanced'],
  ],
] as const)(
  '%s asks its board question and waits for a pick',
  async (step, title, labels) => {
    // The earlier answers that show the step, but never the step's own.
    await open(step, {
      ...(step !== 'approach-count' && { approachCount: '6-20' }),
      ...(step !== 'ask-often' && { askNumber: 'always' }),
    });
    expect(await screen.findByRole('header', { name: title })).toBeTruthy();
    expect(
      screen.getAllByRole('radio').map((row) => row.props.accessibilityLabel),
    ).toEqual(labels);
    expect(continueButton().props.accessibilityState).toMatchObject({
      disabled: true,
    });

    await fireEvent.press(screen.getByRole('radio', { name: labels[1] }));
    expect(
      screen.getByRole('radio', { name: labels[1] }).props.accessibilityState,
    ).toEqual({ checked: true });
    expect(continueButton().props.accessibilityState).toMatchObject({
      disabled: false,
    });
  },
);

it('skips every approach question after "None yet"', async () => {
  const storage = await open('approach-count');
  await fireEvent.press(await screen.findByRole('radio', { name: 'None yet' }));
  await fireEvent.press(continueButton());
  expect(
    await screen.findByRole('header', {
      name: 'How do you rate your ability to create attraction in a conversation?',
    }),
  ).toBeTruthy();
  await fireEvent.press(continueButton());
  // JG 28 (group) is skipped too.
  expect(
    await screen.findByRole('header', {
      name: 'How would you rate your skills with women overall?',
    }),
  ).toBeTruthy();
  expect(savedAnswers(storage).approachCount).toBe('none-yet');
});

it('walks the approach questions in order and skips the number ones after "Never"', async () => {
  await open('approach-count');
  const pick = async (header: string, label: string) => {
    expect(await screen.findByRole('header', { name: header })).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: label }));
    await fireEvent.press(continueButton());
  };
  await pick('How many women have you approached in your lifetime?', '1–5');
  await pick(
    'When you approach women, how does it usually go?',
    'There’s clear attraction',
  );
  await pick('How long are your conversations on average?', '30+ minutes');
  await pick('How often do you ask for her number?', 'Never');
  // JG 24 (contact) is skipped, JG 25 still asks, and JG 26 is skipped.
  await pick(
    'At what point in the conversation do you ask for her number?',
    'After a longer conversation',
  );
  expect(
    await screen.findByRole('header', {
      name: 'How do you rate your ability to create attraction in a conversation?',
    }),
  ).toBeTruthy();
});

it('skips JG 26 when she never gives her contact info', async () => {
  await open('contact', { approachCount: '6-20', askNumber: 'sometimes' });
  await fireEvent.press(await screen.findByRole('radio', { name: 'Never' }));
  await fireEvent.press(continueButton());
  await screen.findByRole('header', {
    name: 'At what point in the conversation do you ask for her number?',
  });
  await fireEvent.press(
    screen.getByRole('radio', { name: 'Right after the opener' }),
  );
  await fireEvent.press(continueButton());
  expect(
    await screen.findByRole('header', {
      name: 'How do you rate your ability to create attraction in a conversation?',
    }),
  ).toBeTruthy();
});
