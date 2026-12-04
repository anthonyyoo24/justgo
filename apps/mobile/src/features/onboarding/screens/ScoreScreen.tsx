import { useMemo } from 'react';
import { ContinueButton } from '../components/ContinueButton';
import { OnboardingScaffold } from '../components/OnboardingScaffold';
import { useOnboarding } from '../OnboardingProvider';
import { approachScore } from '../score';
import { ScoreCard } from './ScoreCard';

/** JG 33: the approach score, its four dimensions and the profile. */
export function ScoreScreen() {
  const { answers, next } = useOnboarding();
  const result = useMemo(() => approachScore(answers), [answers]);
  return (
    <OnboardingScaffold
      contentTop={150}
      footer={<ContinueButton onPress={next} />}
    >
      <ScoreCard result={result} animate />
    </OnboardingScaffold>
  );
}
