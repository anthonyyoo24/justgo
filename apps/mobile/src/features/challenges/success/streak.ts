import {
  progressDay,
  progressMetrics,
} from '../../../data/activity/progress/progress';

type Journal = Parameters<typeof progressMetrics>[0];

/**
 * The streak day a completion opens, or null when it opens none. Only the
 * first completion of the day opens the streak screen, so a later one that
 * day, an unknown attempt or one dated another day returns null. It reads
 * the saved journal and its clock-driven `today`, so it needs no storage.
 */
export function streakOpenedBy(state: Journal, attemptId: string) {
  const day = progressDay(state, state.period.today);
  if (day.totalReps !== 1 || !day.entries.some(({ id }) => id === attemptId))
    return null;
  return progressMetrics(state).currentStreak;
}
