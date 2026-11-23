import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useActivityState } from '../../../app-support/providers/AppProvider';
import { progressMetrics } from '../../../data/activity/progress/progress';
import { MissingCompletion, useOwnedAttempt } from './owned-attempt';
import { StreakView } from './StreakView';

/**
 * The current streak after the first completion of the day. Success's Continue
 * opens it, and its own Continue goes on to Reflection for the same attempt.
 */
export function StreakScreen() {
  const { attemptId } = useLocalSearchParams<{ attemptId?: string }>();
  const attempt = useOwnedAttempt(attemptId);
  const { state } = useActivityState();
  const router = useRouter();
  if (!attempt) return <MissingCompletion />;
  const reflection = {
    pathname: '/reflection',
    params: { attemptId: attempt.id },
  } as const;
  const days = state ? progressMetrics(state).currentStreak : 0;
  if (days < 1) return <Redirect href={reflection} />;
  return (
    <StreakView days={days} onContinue={() => router.replace(reflection)} />
  );
}
