import { Redirect } from 'expo-router';
import { WelcomeScreen } from '../app-support/identity/welcome/WelcomeScreen';
import { useRuntime } from '../app-support/providers/AppProvider';
import { onboardingEnabled } from '../features/onboarding/flag';

export default function WelcomeRoute() {
  const { identity } = useRuntime();
  // With onboarding on, JG 4 is the only Welcome. A typed or stale link goes
  // through access, which opens onboarding for anyone who still needs it.
  if (onboardingEnabled()) return <Redirect href="/access" />;
  return <WelcomeScreen controller={identity} />;
}
