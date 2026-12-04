import { useLocalSearchParams } from 'expo-router';
import { useBeginWelcomeEntry } from '../app-support/identity/welcome/WelcomeTransition';
import { OnboardingFlow } from '../features/onboarding/OnboardingFlow';

export default function OnboardingRoute() {
  const { step } = useLocalSearchParams<{ step?: string }>();
  return (
    <OnboardingFlow
      openAt={step === 'welcome' ? 'welcome' : undefined}
      onEnter={useBeginWelcomeEntry()}
    />
  );
}
