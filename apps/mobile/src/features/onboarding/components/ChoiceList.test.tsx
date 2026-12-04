import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { OnboardingProvider, useOnboarding } from '../OnboardingProvider';
import { ChoiceQuestion } from './ChoiceList';

const storage = {
  getItem: () => Promise.resolve(null),
  setItem: () => Promise.resolve(),
};

function Saved() {
  const { answers } = useOnboarding();
  return (
    <Text>{`saved:${JSON.stringify({ age: answers.ageRange, learned: answers.learnedFrom })}`}</Text>
  );
}

async function show() {
  await render(
    <OnboardingProvider storage={storage}>
      <ChoiceQuestion answerKey="ageRange" />
      <ChoiceQuestion answerKey="learnedFrom" dense />
      <Saved />
    </OnboardingProvider>,
  );
}

const saved = () =>
  JSON.parse(
    (screen.getByText(/^saved:/).props.children as string).slice(6),
  ) as unknown;

it('replaces a single pick', async () => {
  await show();
  await fireEvent.press(await screen.findByRole('radio', { name: '18–24' }));
  await fireEvent.press(screen.getByRole('radio', { name: '25–34' }));
  expect(screen.getByRole('radio', { name: '25–34' })).toBeChecked();
  expect(screen.getByRole('radio', { name: '18–24' })).not.toBeChecked();
  expect(saved()).toEqual({ age: '25-34' });
});

it('toggles multi picks, opens a write-in, and lets Nothing clear them', async () => {
  await show();
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Books' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'YouTube' }));
  await fireEvent.changeText(
    screen.getByLabelText('Which books or authors'),
    'Models',
  );
  expect(saved()).toEqual({
    learned: { picks: ['books', 'youtube'], writeIns: { books: 'Models' } },
  });

  await fireEvent.press(screen.getByRole('checkbox', { name: 'Nothing' }));
  expect(saved()).toEqual({ learned: { picks: ['nothing'] } });
  expect(screen.queryByLabelText('Which books or authors')).toBeNull();
});
