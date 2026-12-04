import type { ComponentType } from 'react';
import { ContinueButton } from './components/ContinueButton';
import { OnboardingScaffold } from './components/OnboardingScaffold';
import { stepDefinition, type StepId } from './flow';
import { useOnboarding } from './OnboardingProvider';
import { AgeScreen } from './screens/AgeScreen';
import { HeyScreen } from './screens/HeyScreen';
import { HopesScreen } from './screens/HopesScreen';
import { ImproveScreen } from './screens/ImproveScreen';
import { LearnedScreen } from './screens/LearnedScreen';
import { MotivationScreen } from './screens/MotivationScreen';
import { NameScreen } from './screens/NameScreen';
import { TriedScreen } from './screens/TriedScreen';

/**
 * Stands in for a step whose screen is not built yet, so the whole flow can be
 * walked. It names the step and its boards and only moves on.
 */
function PlaceholderScreen() {
  const { step, next } = useOnboarding();
  return (
    <OnboardingScaffold
      title={`Step “${step}”`}
      subtitle={`Not built yet (${stepDefinition(step).boards.join(', ')})`}
      footer={<ContinueButton onPress={next} />}
    />
  );
}

/** The screen each step draws. Replace a placeholder when its screen lands. */
export const onboardingScreens: Record<StepId, ComponentType> = {
  hey: HeyScreen,
  problem: PlaceholderScreen,
  promise: PlaceholderScreen,
  welcome: PlaceholderScreen,
  name: NameScreen,
  age: AgeScreen,
  hopes: HopesScreen,
  improve: ImproveScreen,
  motivation: MotivationScreen,
  learned: LearnedScreen,
  tried: TriedScreen,
  'fact-in-person': PlaceholderScreen,
  personalize: PlaceholderScreen,
  quick: PlaceholderScreen,
  recharge: PlaceholderScreen,
  anxiety: PlaceholderScreen,
  'fact-nervous': PlaceholderScreen,
  'approach-count': PlaceholderScreen,
  'approach-outcome': PlaceholderScreen,
  'conversation-length': PlaceholderScreen,
  'ask-often': PlaceholderScreen,
  contact: PlaceholderScreen,
  'ask-when': PlaceholderScreen,
  'after-number': PlaceholderScreen,
  attraction: PlaceholderScreen,
  group: PlaceholderScreen,
  skills: PlaceholderScreen,
  analyzing: PlaceholderScreen,
  generated: PlaceholderScreen,
  scratch: PlaceholderScreen,
  score: PlaceholderScreen,
  'fact-freezing': PlaceholderScreen,
  chart: PlaceholderScreen,
  venues: PlaceholderScreen,
  'reminder-times': PlaceholderScreen,
  commitment: PlaceholderScreen,
  practice: PlaceholderScreen,
  letter: PlaceholderScreen,
  committed: PlaceholderScreen,
  building: PlaceholderScreen,
  plan: PlaceholderScreen,
};
