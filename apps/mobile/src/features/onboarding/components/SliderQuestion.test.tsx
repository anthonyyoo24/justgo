import { StyleSheet, Text } from 'react-native';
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

async function show({ compact = false } = {}) {
  await render(
    <OnboardingProvider storage={storage}>
      <SliderQuestion
        answerKey="recharge"
        accessibilityLabel="How do you recharge?"
        compact={compact}
      />
      <Saved />
    </OnboardingProvider>,
  );
  return screen.findByRole('adjustable', { name: 'How do you recharge?' });
}

it('saves the drawn starting value when it opens', async () => {
  const slider = await show();
  expect(await screen.findByText('saved:5')).toBeTruthy();
  // aria values, which React Native Web also reads, unlike accessibilityValue.
  expect(slider.props).toMatchObject({
    'aria-valuemin': 0,
    'aria-valuemax': 10,
    'aria-valuenow': 5,
  });
  expect(slider).toHaveAccessibilityValue({ min: 0, max: 10, now: 5 });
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

const styleOf = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID).props.style);

it.each([
  // s13: a 38×24 thumb, so 280pt of travel on a 318pt box.
  [false, { width: 38, height: 24, top: 54, left: 140 }],
  // s14, s18 and s19: a 36×22 thumb, so 282pt of travel.
  [true, { width: 36, height: 22, top: 44, left: 141 }],
] as const)('compact %s draws its board size', async (compact, thumb) => {
  await show({ compact });
  await screen.findByText('saved:5');
  await fireEvent(screen.getByTestId('onboarding-slider-track'), 'layout', {
    nativeEvent: { layout: { width: 318, height: 78, x: 0, y: 0 } },
  });
  expect(styleOf('onboarding-slider-thumb')).toMatchObject(thumb);
});

it('steps the compact slider by its 36pt thumb', async () => {
  await show({ compact: true });
  await screen.findByText('saved:5');
  const track = screen.getByTestId('onboarding-slider-track');
  // 236pt wide, so 200pt of travel and 20pt a step.
  await fireEvent(track, 'layout', {
    nativeEvent: { layout: { width: 236, height: 78, x: 0, y: 0 } },
  });
  await fireEvent(track, 'responderGrant', { nativeEvent: { pageX: 100 } });
  await fireEvent(track, 'responderMove', { nativeEvent: { pageX: 140 } });
  await waitFor(() => expect(screen.getByText('saved:7')).toBeTruthy());
  expect(styleOf('onboarding-slider-thumb')).toMatchObject({ left: 140 });
});
