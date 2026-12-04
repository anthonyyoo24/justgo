import { Text } from 'react-native';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { OnboardingProvider, useOnboarding } from '../OnboardingProvider';
import { SliderQuestion } from './SliderQuestion';

const storage = {
  getItem: () => Promise.resolve(null),
  setItem: () => Promise.resolve(),
};

function Saved() {
  const { answers } = useOnboarding();
  return <Text>{`saved:${String(answers.recharge)}`}</Text>;
}

async function show() {
  await render(
    <OnboardingProvider storage={storage}>
      <SliderQuestion
        answerKey="recharge"
        accessibilityLabel="How do you recharge?"
      />
      <Saved />
    </OnboardingProvider>,
  );
  return screen.findByRole('adjustable', { name: 'How do you recharge?' });
}

it('saves the drawn starting value when it opens', async () => {
  const slider = await show();
  expect(await screen.findByText('saved:5')).toBeTruthy();
  expect(slider.props.accessibilityValue).toEqual({ min: 0, max: 10, now: 5 });
});

it('steps by one for a screen reader and stops at the ends', async () => {
  const slider = await show();
  await screen.findByText('saved:5');
  const adjust = (actionName: string) =>
    fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName } });
  await adjust('increment');
  expect(screen.getByText('saved:6')).toBeTruthy();
  await adjust('decrement');
  await adjust('decrement');
  expect(screen.getByText('saved:4')).toBeTruthy();
  for (let step = 0; step < 6; step += 1) await adjust('decrement');
  expect(screen.getByText('saved:0')).toBeTruthy();
});

it('follows a drag across the track', async () => {
  await show();
  await screen.findByText('saved:5');
  const track = screen.getByTestId('onboarding-slider-track');
  // 238pt wide, so 200pt of travel and 20pt a step.
  await fireEvent(track, 'layout', {
    nativeEvent: { layout: { width: 238, height: 88, x: 0, y: 0 } },
  });
  await fireEvent(track, 'responderGrant', { nativeEvent: { pageX: 100 } });
  await fireEvent(track, 'responderMove', { nativeEvent: { pageX: 160 } });
  await waitFor(() => expect(screen.getByText('saved:8')).toBeTruthy());
  await fireEvent(track, 'responderMove', { nativeEvent: { pageX: 900 } });
  expect(screen.getByText('saved:10')).toBeTruthy();
});
