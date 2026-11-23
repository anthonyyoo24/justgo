import { render } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { ChallengeLayout } from './ChallengeLayout';
import { themes } from '../../theme/palettes';

jest.mock('expo-router', () => ({ Link: () => null }));

it('uses the theme background (navy by default) as the challenge screen surface', async () => {
  const screen = await render(
    <ChallengeLayout title="Find a challenge">
      <Text>Card area</Text>
    </ChallengeLayout>,
  );
  const surface = StyleSheet.flatten(
    screen.getByTestId('challenge-screen-surface').props.style,
  ).backgroundColor;
  expect(surface).toBe(themes.dark.colors.background);
});
