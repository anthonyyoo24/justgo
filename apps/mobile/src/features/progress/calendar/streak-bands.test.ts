import { calendarCells } from '../calendar-dates';
import { streakBands } from './streak-bands';

const activeOn =
  (...dates: string[]) =>
  (date: string) =>
    dates.includes(date);

it('joins the runs board P1B-S6 draws and leaves a lone day as its own circle', () => {
  const november = calendarCells('2026-11');
  const days = [
    '2026-11-02',
    '2026-11-03',
    '2026-11-05',
    '2026-11-09',
    '2026-11-10',
    '2026-11-11',
    ...[16, 17, 18, 19, 20, 21].map((day) => `2026-11-${day}`),
  ];
  expect(streakBands(november, activeOn(...days))).toEqual([
    { start: '2026-11-02', row: 0, column: 1, length: 2 },
    { start: '2026-11-05', row: 0, column: 4, length: 1 },
    { start: '2026-11-09', row: 1, column: 1, length: 3 },
    { start: '2026-11-16', row: 2, column: 1, length: 6 },
  ]);
});

it('breaks a run at an idle day', () => {
  expect(
    streakBands(calendarCells('2026-11'), activeOn('2026-11-09', '2026-11-11')),
  ).toEqual([
    { start: '2026-11-09', row: 1, column: 1, length: 1 },
    { start: '2026-11-11', row: 1, column: 3, length: 1 },
  ]);
});

it('keeps days a week apart in separate pills even when their columns touch', () => {
  // November 1 is Sunday on row 0 and November 9 is Monday on row 1.
  expect(
    streakBands(calendarCells('2026-11'), activeOn('2026-11-01', '2026-11-09')),
  ).toEqual([
    { start: '2026-11-01', row: 0, column: 0, length: 1 },
    { start: '2026-11-09', row: 1, column: 1, length: 1 },
  ]);
});

it('continues a run that crosses Saturday as a new pill on the next week row', () => {
  expect(
    streakBands(
      calendarCells('2026-11'),
      activeOn('2026-11-06', '2026-11-07', '2026-11-08', '2026-11-09'),
    ),
  ).toEqual([
    { start: '2026-11-06', row: 0, column: 5, length: 2 },
    { start: '2026-11-08', row: 1, column: 0, length: 2 },
  ]);
});

it('starts at the month’s first day and stops at its last, whatever the neighbours did', () => {
  // September 2026 starts on a Tuesday and ends on a Wednesday.
  const bands = streakBands(calendarCells('2026-09'), () => true);
  expect(bands[0]).toEqual({
    start: '2026-09-01',
    row: 0,
    column: 2,
    length: 5,
  });
  expect(bands.at(-1)).toEqual({
    start: '2026-09-27',
    row: 4,
    column: 0,
    length: 4,
  });
  expect(bands.map((band) => band.length)).toEqual([5, 7, 7, 7, 4]);
});
