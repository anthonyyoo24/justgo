import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import {
  parseAnswers,
  type AnswerKey,
  type AnswerValue,
  type OnboardingAnswers,
} from './answers';
import {
  firstStep,
  isStepId,
  nextStep,
  previousStep,
  pruneHiddenAnswers,
  shownStepFrom,
  stepDefinition,
  stepProgress,
  type StepId,
  type StepProgress,
} from './flow';

/**
 * The onboarding answers and the step to resume on, saved on this phone only.
 * They belong to the installation, not to an account, and never sync.
 */
export const onboardingStorageKey = 'justgo:onboarding:v1';
export type OnboardingStorage = Pick<
  typeof AsyncStorage,
  'getItem' | 'setItem'
>;

export type OnboardingState = {
  readonly step: StepId;
  readonly answers: OnboardingAnswers;
  /** True once the user moved past the last step. */
  readonly completed: boolean;
};

const freshState: OnboardingState = {
  step: firstStep,
  answers: {},
  completed: false,
};

/** Reads a save, falling back to the first step for anything unreadable. */
export function parseOnboardingState(raw: string | null): OnboardingState {
  if (raw === null) return freshState;
  let saved: unknown;
  try {
    saved = JSON.parse(raw);
  } catch {
    return freshState;
  }
  if (typeof saved !== 'object' || saved === null) return freshState;
  const record = saved as Record<string, unknown>;
  const answers = pruneHiddenAnswers(parseAnswers(record.answers));
  const step = isStepId(record.step)
    ? shownStepFrom(record.step, answers)
    : firstStep;
  return { step, answers, completed: record.completed === true };
}

export type OnboardingController = OnboardingState & {
  /** Where the progress bar stands, or null on a bare step. */
  readonly progress: StepProgress | null;
  readonly canGoBack: boolean;
  /** Saves one answer. `undefined` clears it. */
  answer: <K extends AnswerKey>(
    key: K,
    value: AnswerValue<K> | undefined,
  ) => void;
  /** Moves on from the current step, or completes the flow after the last. */
  next: () => void;
  back: () => void;
};

const OnboardingContext = createContext<OnboardingController | null>(null);

export function useOnboarding(): OnboardingController {
  const value = useContext(OnboardingContext);
  if (!value) throw new Error('OnboardingProvider is required');
  return value;
}

/**
 * Holds the flow's state and saves each change in order. A failed save keeps
 * the state in memory, so the flow goes on and only a kill loses it. Children
 * render once the save is read, so no answer races the hydration.
 *
 * `openAt` moves the saved flow to that step once, when the save is read, and
 * reopens a finished flow there. The saved answers stay as they are.
 */
export function OnboardingProvider({
  children,
  storage = AsyncStorage,
  fallback = null,
  openAt,
}: PropsWithChildren<{
  storage?: OnboardingStorage | undefined;
  fallback?: React.ReactNode;
  openAt?: StepId | undefined;
}>) {
  const [adapter] = useState(() => storage);
  const [opening] = useState(() => openAt);
  const [state, setState] = useState<OnboardingState | null>(null);
  const saved = useRef<OnboardingState | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let cancelled = false;
    void adapter
      .getItem(onboardingStorageKey)
      .then(parseOnboardingState, () => freshState)
      .then((loaded) => {
        if (cancelled) return;
        saved.current = loaded;
        // A changed step differs from the save, so the next effect stores it.
        setState(
          opening ? { ...loaded, step: opening, completed: false } : loaded,
        );
      });
    return () => {
      cancelled = true;
    };
  }, [adapter, opening]);

  useEffect(() => {
    if (!state || state === saved.current) return;
    saved.current = state;
    const json = JSON.stringify(state);
    queue.current = queue.current
      .then(() => adapter.setItem(onboardingStorageKey, json))
      .catch(() => {
        // The state stays in memory; the next change tries again.
      });
  }, [state, adapter]);

  const answer = useCallback(
    <K extends AnswerKey>(key: K, value: AnswerValue<K> | undefined) =>
      setState((current) => {
        if (!current) return current;
        const answers: Record<string, unknown> = { ...current.answers };
        if (value === undefined) delete answers[key];
        else answers[key] = value;
        return { ...current, answers: answers };
      }),
    [],
  );

  const step = state?.step;
  // Each move names the step it leaves, so a double tap moves only once.
  const next = useCallback(() => {
    setState((current) => {
      if (!current || current.step !== step) return current;
      const answers = pruneHiddenAnswers(current.answers);
      const following = nextStep(current.step, answers);
      return following
        ? { ...current, step: following, answers }
        : { ...current, answers, completed: true };
    });
  }, [step]);
  const back = useCallback(() => {
    setState((current) => {
      if (!current || current.step !== step) return current;
      const previous = previousStep(current.step, current.answers);
      return previous ? { ...current, step: previous } : current;
    });
  }, [step]);

  const value = useMemo<OnboardingController | null>(
    () =>
      state && {
        ...state,
        progress: stepProgress(state.step, state.answers),
        canGoBack:
          stepDefinition(state.step).chrome === 'bar' &&
          previousStep(state.step, state.answers) !== null,
        answer,
        next,
        back,
      },
    [state, answer, next, back],
  );
  if (!value) return <>{fallback}</>;
  return (
    <OnboardingContext.Provider value={value}>
      {children}
    </OnboardingContext.Provider>
  );
}
