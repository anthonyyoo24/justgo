import { useMemo } from 'react';
import { useActivityState } from '../../../app-support/providers/AppProvider';
import {
  progressCalendar,
  progressMetrics,
} from '../../../data/activity/progress/progress';
import { challengeWeek, weekDates, type WeekDay } from './week';

/**
 * The deck header's streak and this week's rings, read from the same local
 * activity Progress uses. The week stays null until that activity is readable.
 */
export function useDeckProgress(): { streak: number; week: WeekDay[] | null } {
  const { state: activity } = useActivityState();
  return useMemo(() => {
    if (!activity) return { streak: 0, week: null };
    const today = activity.period.today;
    const months = new Set(weekDates(today).map((date) => date.slice(0, 7)));
    const active = new Set(
      [...months].flatMap((month) =>
        progressCalendar(activity, month).days.map((day) => day.date),
      ),
    );
    return {
      streak: progressMetrics(activity).currentStreak,
      week: challengeWeek(today, active),
    };
  }, [activity]);
}
