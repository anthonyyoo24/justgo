import { fireEvent, render, screen } from '@testing-library/react-native';
import type { OnboardingAnswers } from '../answers';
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

function memoryStorage(saved: { step: string; answers: OnboardingAnswers }) {
  const data = new Map([[onboardingStorageKey, JSON.stringify(saved)]]);
  const storage = {
    getItem: (key: string) => Promise.resolve(data.get(key) ?? null),
    setItem: (key: string, value: string) => {
      data.set(key, value);
      return Promise.resolve();
    },
  };
  const read = () =>
    JSON.parse(data.get(onboardingStorageKey) ?? '{}') as {
      step: string;
      answers: OnboardingAnswers;
    };
  return { storage, saved: read };
}

async function open(step: string, answers: OnboardingAnswers = {}) {
  const memory = memoryStorage({ step, answers });
  await render(<OnboardingFlow storage={memory.storage} />);
  return memory;
}

const continueButton = () => screen.getByRole('button', { name: 'Continue' });

it('asks for a name, waits for one, and keeps it trimmed on the phone', async () => {
  const { saved } = await open('name');
  expect(
    await screen.findByRole('header', { name: 'What should we call you?' }),
  ).toBeTruthy();
  const field = screen.getByLabelText('Your name');
  expect(field.props.placeholder).toBe('Enter your name');
  expect(continueButton()).toBeDisabled();

  await fireEvent.changeText(field, '   ');
  expect(continueButton()).toBeDisabled();
  await fireEvent.changeText(field, ' Anthony ');
  expect(continueButton()).toBeEnabled();
  await fireEvent.press(continueButton());

  expect(
    await screen.findByRole('header', { name: 'How old are you?' }),
  ).toBeTruthy();
  expect(saved()).toMatchObject({ step: 'age', answers: { name: 'Anthony' } });
});

it('clears the name when the field is emptied', async () => {
  const { saved } = await open('name', { name: 'Ant' });
  const field = await screen.findByLabelText('Your name');
  expect(field.props.value).toBe('Ant');
  await fireEvent.changeText(field, '');
  expect(continueButton()).toBeDisabled();
  expect(saved().answers).toEqual({});
});

it('takes one age range and moves on to the hopes', async () => {
  const { saved } = await open('age');
  expect(
    await screen.findByText('So your challenges fit where you are in life.'),
  ).toBeTruthy();
  expect(continueButton()).toBeDisabled();
  await fireEvent.press(screen.getByRole('radio', { name: '25–34' }));
  await fireEvent.press(continueButton());
  expect(
    await screen.findByRole('header', {
      name: 'What are you hoping to get out of JustGO?',
    }),
  ).toBeTruthy();
  expect(saved().answers).toEqual({ ageRange: '25-34' });
});

it.each([
  ['hopes', 'Make more friends', 'improve', 'What do you want to improve?'],
  ['improve', 'Texting', 'motivation', 'What motivated you to come here?'],
  ['learned', 'TikTok', 'tried', 'How have you met women in the past?'],
])(
  'lets %s continue once something is picked',
  async (step, option, following, header) => {
    const { saved } = await open(step);
    const row = await screen.findByRole('checkbox', { name: option });
    expect(continueButton()).toBeDisabled();
    await fireEvent.press(row);
    expect(row).toBeChecked();
    await fireEvent.press(continueButton());
    expect(await screen.findByRole('header', { name: header })).toBeTruthy();
    expect(saved().step).toBe(following);
  },
);

it('shows Other’s hint until it is picked, then opens its write-in', async () => {
  const { saved } = await open('improve');
  await fireEvent.press(
    await screen.findByRole('checkbox', {
      name: 'Other, Tap to write your own',
    }),
  );
  expect(screen.queryByText('Tap to write your own')).toBeNull();
  // The hint is hidden, so the row's name drops it too.
  const other = screen.getByRole('checkbox', { name: 'Other' });
  expect(other).toBeChecked();
  await fireEvent.changeText(screen.getByLabelText('Your own'), 'Eye contact');
  expect(saved().answers).toEqual({
    improve: { picks: ['other'], writeIns: { other: 'Eye contact' } },
  });
});

it('takes one motivation and replaces it on a second tap', async () => {
  const { saved } = await open('motivation');
  await fireEvent.press(
    await screen.findByRole('radio', {
      name: 'A girl I’m interested in, Gym, class, café',
    }),
  );
  await fireEvent.press(
    screen.getByRole('radio', { name: 'Moving to a new city' }),
  );
  expect(saved().answers).toEqual({ motivation: 'moving' });
  await fireEvent.press(continueButton());
  expect(
    await screen.findByRole('header', {
      name: 'What resources have you used to learn?',
    }),
  ).toBeTruthy();
});

it('lets Nothing clear the past ways of meeting women', async () => {
  const { saved } = await open('tried', {
    metBefore: { picks: ['apps', 'nightlife'] },
  });
  await fireEvent.press(
    await screen.findByRole('checkbox', { name: 'Nothing' }),
  );
  expect(
    screen.getByRole('checkbox', { name: 'Dating apps' }),
  ).not.toBeChecked();
  expect(saved().answers).toEqual({ metBefore: { picks: ['nothing'] } });
  expect(continueButton()).toBeEnabled();
});

it('goes back from age to the name with the name kept', async () => {
  await open('age', { name: 'Anthony' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Back' }));
  expect((await screen.findByLabelText('Your name')).props.value).toBe(
    'Anthony',
  );
});
