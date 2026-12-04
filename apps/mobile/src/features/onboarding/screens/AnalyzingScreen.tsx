import { LoaderScreen } from '../components/LoaderScreen';
import { useOnboarding } from '../OnboardingProvider';

/** JG 30: a loader that names him when JG 5 has his name. */
export function AnalyzingScreen() {
  const { answers } = useOnboarding();
  const name = answers.name?.trim();
  return (
    <LoaderScreen
      text={
        name ? `Analyzing your answers, ${name}…` : 'Analyzing your answers…'
      }
    />
  );
}
