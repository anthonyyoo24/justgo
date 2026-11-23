import { challengeWeek, weekDates, weekDayLabel } from './week';

it('runs Sunday to Saturday across a month and year boundary', () => {
  expect(weekDates('2026-12-31')).toEqual([
    '2026-12-27',
    '2026-12-28',
    '2026-12-29',
    '2026-12-30',
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
  ]);
  expect(weekDates('2026-11-22')[0]).toBe('2026-11-22');
  expect(weekDates('2026-11-28')[6]).toBe('2026-11-28');
});

it('labels each day by what happened, with today and the days ahead', () => {
  const week = challengeWeek(
    '2026-11-25',
    new Set(['2026-11-23', '2026-11-25', '2026-11-26']),
  );
  expect(week.map(weekDayLabel)).toEqual([
    'SUN 22, no challenge',
    'MON 23, went out',
    'TUE 24, no challenge',
    'WED 25, today, went out',
    'THU 26',
    'FRI 27',
    'SAT 28',
  ]);
  expect(week.filter((day) => day.done).map((day) => day.date)).toEqual([
    '2026-11-23',
    '2026-11-25',
    '2026-11-26',
  ]);
  expect(weekDayLabel(challengeWeek('2026-11-25', new Set())[3]!)).toBe(
    'WED 25, today',
  );
});
