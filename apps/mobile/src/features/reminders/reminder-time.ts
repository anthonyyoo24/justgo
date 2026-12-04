import type {
  ReminderSlot,
  ReminderTime,
} from '../../app-support/notifications/daily-reminders';

export const slotLabels: Record<ReminderSlot, string> = {
  morning: 'Morning',
  midday: 'Midday',
  evening: 'Evening',
};

export type Meridiem = 'AM' | 'PM';
/** A 12-hour clock face: 1–12, 0–59 and AM or PM. */
export type ClockTime = { hour12: number; minute: number; meridiem: Meridiem };

export function toClock({ hour, minute }: ReminderTime): ClockTime {
  return {
    hour12: hour % 12 === 0 ? 12 : hour % 12,
    minute,
    meridiem: hour < 12 ? 'AM' : 'PM',
  };
}

export function fromClock({ hour12, minute, meridiem }: ClockTime) {
  const hour = (hour12 % 12) + (meridiem === 'PM' ? 12 : 0);
  return { hour, minute } satisfies ReminderTime;
}

/** "8:00 AM", as the rows and the wheel's name show it. */
export function formatReminderTime(time: ReminderTime) {
  const { hour12, minute, meridiem } = toClock(time);
  return `${hour12}:${String(minute).padStart(2, '0')} ${meridiem}`;
}
