import { LoaderScreen } from '../components/LoaderScreen';
import { useOnboarding } from '../OnboardingProvider';

/**
 * JG 16: "A few quick questions, <name>." It moves on by itself, and leaves
 * the name out when none was given.
 */
export function QuickScreen() {
  const name = useOnboarding().answers.name?.trim();
  return (
    <LoaderScreen
      text={name ? `A few quick questions, ${name}.` : 'A few quick questions.'}
    />
  );
}
