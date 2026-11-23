import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { useJournal } from '../../../app-support/providers/AppProvider';
import { streakOpenedBy } from './streak';

/**
 * Where Success's Continue goes for a completed attempt: the streak screen
 * after the first completion of the day, and Reflection otherwise. The streak
 * screen then continues to Reflection with the same attempt.
 */
export function useSuccessContinue() {
  const router = useRouter();
  const repository = useJournal();
  return useCallback(
    (attemptId: string) => {
      const state = repository?.store.getState();
      const opensStreak = state && streakOpenedBy(state, attemptId) !== null;
      router.replace({
        pathname: opensStreak ? '/streak' : '/reflection',
        params: { attemptId },
      });
    },
    [repository, router],
  );
}
