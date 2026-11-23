import {
  progressCalendar,
  progressMetrics,
} from '../../../data/activity/progress/progress';

type ProgressState = Parameters<typeof progressMetrics>[0];

/**
 * What finishing the active challenge does to the streak. Before today's first
 * completion the streak still counts from yesterday, so finishing grows it by
 * one. After it, finishing again keeps the same count.
 */
export type StreakForecast = { days: number; grows: boolean };

export function streakForecast(
  state: ProgressState | null | undefined,
): StreakForecast | null {
  if (!state?.ready) return null;
  const today = state.period.today;
  const { currentStreak } = progressMetrics(state);
  const doneToday = progressCalendar(state, today.slice(0, 7)).days.some(
    (day) => day.date === today,
  );
  return doneToday
    ? { days: currentStreak, grows: false }
    : { days: currentStreak + 1, grows: true };
}

export function streakLine({ days, grows }: StreakForecast) {
  const count = `${days} ${days === 1 ? 'day' : 'days'}`;
  return grows
    ? `Finish it to make your streak ${count}.`
    : `Your streak is ${count}.`;
}
