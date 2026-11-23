import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useActivityState } from '../../../app-support/providers/AppProvider';
import { useDeckProgress } from '../deck/useDeckProgress';
import {
  CompletionLoading,
  MissingCompletion,
  useOwnedAttempt,
} from './owned-attempt';
import { streakOpenedBy } from './streak';
import { StreakView } from './StreakView';

/**
 * The streak screen opens only for the day's first completion, the same rule
 * Success uses to send it here, so a typed link for any other completion goes
 * on to its Reflection. It waits while saved activity is still loading.
 */
export function StreakScreen() {
  const { attemptId } = useLocalSearchParams<{ attemptId?: string }>();
  const owned = useOwnedAttempt(attemptId);
  const { state } = useActivityState();
  const { week } = useDeckProgress();
  const router = useRouter();
  if (owned.status === 'missing') return <MissingCompletion />;
  if (owned.status === 'loading' || !state)
    return <CompletionLoading testID="streak-loading" />;
  const { attempt } = owned;
  const reflection = {
    pathname: '/reflection',
    params: { attemptId: attempt.id },
  } as const;
  const days = streakOpenedBy(state, attempt.id);
  if (days === null || days < 1) return <Redirect href={reflection} />;
  return (
    <StreakView
      days={days}
      week={week}
      onContinue={() => router.replace(reflection)}
    />
  );
}
