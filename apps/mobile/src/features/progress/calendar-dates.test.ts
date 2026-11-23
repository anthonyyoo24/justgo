import { weekDates } from '../challenges/deck/week';
import {
  calendarCells,
  activityTime,
  dayLabel,
  moveMonth,
} from './calendar-dates';

it('navigates across year boundaries and makes Sunday-first month grids without local date drift', () => {
  expect(moveMonth('2026-12', 1)).toBe('2027-01');
  expect(moveMonth('2027-01', -1)).toBe('2026-12');
  const september = calendarCells('2026-09');
  expect(september.slice(0, 3)).toEqual([null, null, '2026-09-01']);
  expect(september).toContain('2026-09-30');
  expect(september.length % 7).toBe(0);
  expect(dayLabel('2026-09-18')).toBe('Friday, September 18');
});

it('formats a completion in its frozen time zone', () => {
  expect(activityTime('2026-11-01T05:30:00Z', 'America/Toronto')).toBe(
    '1:30 AM',
  );
  expect(activityTime('2026-11-01T05:30:00Z', 'Europe/London')).toBe('5:30 AM');
});

it('starts each calendar row on the same day as the deck week row', () => {
  for (const date of ['2026-09-01', '2026-11-23', '2026-11-29', '2027-02-28']) {
    const cells = calendarCells(date.slice(0, 7));
    const index = cells.indexOf(date);
    const row = cells.slice(index - (index % 7), index - (index % 7) + 7);
    const week = weekDates(date);
    row.forEach((cell, column) => {
      if (cell) expect(cell).toBe(week[column]);
    });
  }
});
