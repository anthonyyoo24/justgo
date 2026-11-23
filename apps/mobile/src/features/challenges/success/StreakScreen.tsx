import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { useActivityState } from '../../../app-support/providers/AppProvider';
import { useTheme } from '../../../platform/appearance/appearance';
import { useDeckProgress } from '../deck/useDeckProgress';
import { MissingCompletion, useOwnedAttempt } from './owned-attempt';
import { streakOpenedBy } from './streak';
import { StreakView } from './StreakView';

/**
 * The streak screen opens only for the day's first completion, the same rule
 * Success uses to send it here, so a typed link for any other completion goes
 * on to its Reflection. It waits while saved activity is still loading.
 */
export function StreakScreen() {
  const { attemptId } = useLocalSearchParams<{ attemptId?: string }>();
  const attempt = useOwnedAttempt(attemptId);
  const { state } = useActivityState();
  const { week } = useDeckProgress();
  const { colors } = useTheme();
  const router = useRouter();
  if (!attempt) return <MissingCompletion />;
  if (!state)
    return (
      <View
        testID="streak-loading"
        style={{ flex: 1, backgroundColor: colors.background }}
      />
    );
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
