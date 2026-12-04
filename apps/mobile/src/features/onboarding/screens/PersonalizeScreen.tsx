import { Text } from 'react-native';
import { LoaderScreen } from '../components/LoaderScreen';
import { onboardingColors } from '../components/onboarding-style';

/** JG 15: "Now let’s personalize your growth plan." It moves on by itself. */
export function PersonalizeScreen() {
  return (
    <LoaderScreen
      text={
        <>
          Now let’s personalize{' '}
          <Text style={{ color: onboardingColors.peach }}>
            your growth plan
          </Text>
          .
        </>
      }
    />
  );
}
