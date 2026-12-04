import type { ComponentType } from 'react';
import { ContinueButton } from './components/ContinueButton';
import { OnboardingScaffold } from './components/OnboardingScaffold';
import { stepDefinition, type StepId } from './flow';
import { useOnboarding } from './OnboardingProvider';
import { AgeScreen } from './screens/AgeScreen';
import { AnalyzingScreen } from './screens/AnalyzingScreen';
import { ChartScreen } from './screens/ChartScreen';
import { FactFreezingScreen } from './screens/FactFreezingScreen';
import { FactInPersonScreen } from './screens/FactInPersonScreen';
import { FactNervousScreen } from './screens/FactNervousScreen';
import { GeneratedScreen } from './screens/GeneratedScreen';
import { HeyScreen } from './screens/HeyScreen';
import { HopesScreen } from './screens/HopesScreen';
import { ImproveScreen } from './screens/ImproveScreen';
import { LearnedScreen } from './screens/LearnedScreen';
import { MotivationScreen } from './screens/MotivationScreen';
import { NameScreen } from './screens/NameScreen';
import { PersonalizeScreen } from './screens/PersonalizeScreen';
import { ProblemScreen } from './screens/ProblemScreen';
import { PromiseScreen } from './screens/PromiseScreen';
import { QuickScreen } from './screens/QuickScreen';
import { ReminderTimesScreen } from './screens/ReminderTimesScreen';
import { ScoreScreen } from './screens/ScoreScreen';
import { ScratchScreen } from './screens/ScratchScreen';
import { TriedScreen } from './screens/TriedScreen';
import { VenuesScreen } from './screens/VenuesScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';
import {
  AfterNumberScreen,
  AnxietyScreen,
  ApproachCountScreen,
  ApproachOutcomeScreen,
  AskOftenScreen,
  AskWhenScreen,
  AttractionScreen,
  ContactScreen,
  ConversationLengthScreen,
  GroupScreen,
  RechargeScreen,
  SkillsScreen,
} from './screens/QuizScreens';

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
  problem: ProblemScreen,
  promise: PromiseScreen,
  welcome: WelcomeScreen,
  name: NameScreen,
  age: AgeScreen,
  hopes: HopesScreen,
  improve: ImproveScreen,
  motivation: MotivationScreen,
  learned: LearnedScreen,
  tried: TriedScreen,
  'fact-in-person': FactInPersonScreen,
  personalize: PersonalizeScreen,
  quick: QuickScreen,
  recharge: RechargeScreen,
  anxiety: AnxietyScreen,
  'fact-nervous': FactNervousScreen,
  'approach-count': ApproachCountScreen,
  'approach-outcome': ApproachOutcomeScreen,
  'conversation-length': ConversationLengthScreen,
  'ask-often': AskOftenScreen,
  contact: ContactScreen,
  'ask-when': AskWhenScreen,
  'after-number': AfterNumberScreen,
  attraction: AttractionScreen,
  group: GroupScreen,
  skills: SkillsScreen,
  analyzing: AnalyzingScreen,
  generated: GeneratedScreen,
  scratch: ScratchScreen,
  score: ScoreScreen,
  'fact-freezing': FactFreezingScreen,
  chart: ChartScreen,
  venues: VenuesScreen,
  'reminder-times': ReminderTimesScreen,
  commitment: PlaceholderScreen,
  practice: PlaceholderScreen,
  letter: PlaceholderScreen,
  committed: PlaceholderScreen,
  building: PlaceholderScreen,
  plan: PlaceholderScreen,
};
