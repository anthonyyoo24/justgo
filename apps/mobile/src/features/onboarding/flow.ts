import { answerKeys, type AnswerKey, type OnboardingAnswers } from './answers';

/**
 * The onboarding steps in order, one per screen. `boards` names the navy
 * boards a step draws (JG 5 and JG 6 are one Name screen, filled and empty).
 * JG 8 (attribution) and JG 11b (start date) are out of the flow.
 *
 * - `chrome`: `bare` steps draw no Back button or progress bar.
 * - `answers`: the keys the step owns. A hidden step's answers are dropped.
 * - `showIf`: the step shows only when it returns true.
 * - `auto`: the step moves on by itself (a loader), so Back skips over it.
 */
export type StepDefinition = {
  readonly id: string;
  readonly boards: readonly string[];
  readonly chrome: 'bare' | 'bar';
  readonly answers: readonly AnswerKey[];
  readonly showIf?: (answers: OnboardingAnswers) => boolean;
  readonly auto?: true;
};

/** JG 20 "None yet" hides the steps about how approaches go. */
const hasApproached = (answers: OnboardingAnswers) =>
  answers.approachCount !== 'none-yet';
/** JG 23 "Never" hides the steps about getting her number. */
const asksForNumber = (answers: OnboardingAnswers) =>
  hasApproached(answers) && answers.askNumber !== 'never';

export const steps = [
  { id: 'hey', boards: ['JG 1'], chrome: 'bare', answers: [] },
  { id: 'problem', boards: ['JG 2'], chrome: 'bare', answers: [] },
  { id: 'promise', boards: ['JG 3'], chrome: 'bare', answers: [] },
  { id: 'welcome', boards: ['JG 4'], chrome: 'bare', answers: [] },
  { id: 'name', boards: ['JG 5', 'JG 6'], chrome: 'bar', answers: ['name'] },
  { id: 'age', boards: ['JG 7'], chrome: 'bar', answers: ['ageRange'] },
  { id: 'hopes', boards: ['JG 9'], chrome: 'bar', answers: ['hopes'] },
  { id: 'improve', boards: ['JG 10'], chrome: 'bar', answers: ['improve'] },
  {
    id: 'motivation',
    boards: ['JG 11'],
    chrome: 'bar',
    answers: ['motivation'],
  },
  { id: 'learned', boards: ['JG 12'], chrome: 'bar', answers: ['learnedFrom'] },
  { id: 'tried', boards: ['JG 13'], chrome: 'bar', answers: ['metBefore'] },
  { id: 'fact-in-person', boards: ['JG 14'], chrome: 'bar', answers: [] },
  {
    id: 'personalize',
    boards: ['JG 15'],
    chrome: 'bar',
    answers: [],
    auto: true,
  },
  { id: 'quick', boards: ['JG 16'], chrome: 'bar', answers: [], auto: true },
  { id: 'recharge', boards: ['JG 17'], chrome: 'bar', answers: ['recharge'] },
  {
    id: 'anxiety',
    boards: ['JG 18'],
    chrome: 'bar',
    answers: ['approachAnxiety'],
  },
  { id: 'fact-nervous', boards: ['JG 19'], chrome: 'bar', answers: [] },
  {
    id: 'approach-count',
    boards: ['JG 20'],
    chrome: 'bar',
    answers: ['approachCount'],
  },
  {
    id: 'approach-outcome',
    boards: ['JG 21'],
    chrome: 'bar',
    answers: ['approachOutcome'],
    showIf: hasApproached,
  },
  {
    id: 'conversation-length',
    boards: ['JG 22'],
    chrome: 'bar',
    answers: ['conversationLength'],
    showIf: hasApproached,
  },
  {
    id: 'ask-often',
    boards: ['JG 23'],
    chrome: 'bar',
    answers: ['askNumber'],
    showIf: hasApproached,
  },
  {
    id: 'contact',
    boards: ['JG 24'],
    chrome: 'bar',
    answers: ['numberSuccess'],
    showIf: asksForNumber,
  },
  {
    id: 'ask-when',
    boards: ['JG 25'],
    chrome: 'bar',
    answers: ['askTiming'],
    showIf: hasApproached,
  },
  {
    id: 'after-number',
    boards: ['JG 26'],
    chrome: 'bar',
    answers: ['afterNumber'],
    showIf: (answers) =>
      asksForNumber(answers) && answers.numberSuccess !== 'never',
  },
  {
    id: 'attraction',
    boards: ['JG 27'],
    chrome: 'bar',
    answers: ['attraction'],
  },
  {
    id: 'group',
    boards: ['JG 28'],
    chrome: 'bar',
    answers: ['groupComfort'],
    showIf: hasApproached,
  },
  { id: 'skills', boards: ['JG 29'], chrome: 'bar', answers: ['skillLevel'] },
  {
    id: 'analyzing',
    boards: ['JG 30'],
    chrome: 'bar',
    answers: [],
    auto: true,
  },
  {
    id: 'generated',
    boards: ['JG 31'],
    chrome: 'bar',
    answers: [],
    auto: true,
  },
  { id: 'scratch', boards: ['JG 32'], chrome: 'bar', answers: [] },
  { id: 'score', boards: ['JG 33'], chrome: 'bar', answers: [] },
  { id: 'fact-freezing', boards: ['JG 34'], chrome: 'bar', answers: [] },
  { id: 'chart', boards: ['JG 35'], chrome: 'bar', answers: [] },
  { id: 'venues', boards: ['JG 36'], chrome: 'bar', answers: ['venues'] },
  {
    id: 'reminder-times',
    boards: ['JG 37'],
    chrome: 'bar',
    answers: ['reminderTimes'],
  },
  {
    id: 'commitment',
    boards: ['JG 38'],
    chrome: 'bar',
    answers: ['commitment'],
  },
  { id: 'practice', boards: ['JG 39'], chrome: 'bar', answers: ['practice'] },
  { id: 'letter', boards: ['JG 40'], chrome: 'bar', answers: ['committedOn'] },
  {
    id: 'committed',
    boards: ['JG 41'],
    chrome: 'bar',
    answers: [],
    auto: true,
  },
  {
    id: 'building',
    boards: ['JG 42'],
    chrome: 'bare',
    answers: [],
    auto: true,
  },
  { id: 'plan', boards: ['JG 43'], chrome: 'bar', answers: [] },
] as const satisfies readonly StepDefinition[];

export type StepId = (typeof steps)[number]['id'];
export const firstStep: StepId = steps[0].id;
export const stepIds: readonly StepId[] = steps.map((step) => step.id);

const definitions: readonly (StepDefinition & { id: StepId })[] = steps;
const byId = new Map(definitions.map((step) => [step.id, step]));

export function isStepId(value: unknown): value is StepId {
  return typeof value === 'string' && byId.has(value as StepId);
}

export function stepDefinition(id: StepId): StepDefinition & { id: StepId } {
  const step = byId.get(id);
  if (!step) throw new Error(`Unknown onboarding step: ${id}`);
  return step;
}

function isShown(step: StepDefinition, answers: OnboardingAnswers) {
  return step.showIf?.(answers) ?? true;
}

/** The steps these answers show, in order. */
export function shownSteps(answers: OnboardingAnswers): StepId[] {
  return steps.filter((step) => isShown(step, answers)).map((step) => step.id);
}

/** The next shown step after `id`, or null when `id` is the last. */
export function nextStep(
  id: StepId,
  answers: OnboardingAnswers,
): StepId | null {
  const later = definitions.slice(stepIds.indexOf(id) + 1);
  return later.find((step) => isShown(step, answers))?.id ?? null;
}

/**
 * The shown step Back returns to, skipping loaders, which would only move
 * forward again. Null when nothing before `id` can take the user back.
 */
export function previousStep(
  id: StepId,
  answers: OnboardingAnswers,
): StepId | null {
  const earlier = definitions.slice(0, Math.max(stepIds.indexOf(id), 0));
  return (
    earlier.findLast((step) => isShown(step, answers) && !step.auto)?.id ?? null
  );
}

/**
 * The first shown step at or after `id`, for a resumed save. A loader resumes
 * on itself, so a kill mid-loader replays it.
 */
export function shownStepFrom(id: StepId, answers: OnboardingAnswers): StepId {
  if (isShown(stepDefinition(id), answers)) return id;
  return nextStep(id, answers) ?? id;
}

export type StepProgress = {
  /** This step's place among the shown steps, counting from 1. */
  readonly step: number;
  readonly of: number;
  /** The bar's fill, from 0 to 1. */
  readonly fraction: number;
};

/**
 * The step's place among the steps these answers show, so the bar never
 * jumps over a skipped branch. Bare steps draw no bar, so they return null.
 */
export function stepProgress(
  id: StepId,
  answers: OnboardingAnswers,
): StepProgress | null {
  if (stepDefinition(id).chrome === 'bare') return null;
  const shown = shownSteps(answers);
  const index = shown.indexOf(id);
  if (index < 0) return null;
  return {
    step: index + 1,
    of: shown.length,
    fraction: (index + 1) / shown.length,
  };
}

/**
 * Drops the answers of every step these answers hide, until nothing changes,
 * so the score never reads an answer from a branch the user left.
 */
export function pruneHiddenAnswers(
  answers: OnboardingAnswers,
): OnboardingAnswers {
  let current = answers;
  for (;;) {
    const hidden = new Set<AnswerKey>(
      steps
        .filter((step) => !isShown(step, current))
        .flatMap((step) => step.answers),
    );
    const kept = Object.fromEntries(
      answerKeys
        .filter((key) => key in current && !hidden.has(key))
        .map((key) => [key, current[key]]),
    ) as OnboardingAnswers;
    if (Object.keys(kept).length === Object.keys(current).length) return kept;
    current = kept;
  }
}
