import type { OnboardingAnswers } from './answers';
import {
  addDays,
  firstReminder,
  habitDay,
  joinList,
  localDay,
  longDate,
  planPace,
  shortDate,
  venueChoices,
  venueNames,
  venuePlaces,
} from './plan';

const at = (year: number, month: number, date: number, hour = 12) =>
  new Date(year, month - 1, date, hour).getTime();

it('reads the local calendar day and steps across months and years', () => {
  expect(localDay(at(2026, 12, 4, 0))).toBe('2026-12-04');
  expect(localDay(at(2026, 12, 4, 23))).toBe('2026-12-04');
  expect(addDays('2026-12-04', 60)).toBe('2027-02-02');
  expect(addDays('2028-01-15', 60)).toBe('2028-03-15');
  expect(addDays('2026-03-01', 0)).toBe('2026-03-01');
});

it('formats the letter and habit dates', () => {
  expect(shortDate('2026-12-04')).toBe('4 Dec 2026');
  expect(longDate('2027-02-02')).toBe('February 2, 2027');
});

it('puts the habit 60 days after the commitment day, or after today', () => {
  expect(habitDay({}, at(2026, 12, 4))).toBe('2027-02-02');
  expect(habitDay({ committedOn: '2026-11-30' }, at(2026, 12, 4))).toBe(
    '2027-01-29',
  );
});

it('names the picked venues in the board order', () => {
  const answers: OnboardingAnswers = {
    venues: { picks: ['transit', 'cafe', 'gym'] },
  };
  expect(venueNames(answers)).toBe('Cafe, Gym and Transit');
  expect(venueChoices(answers)).toBe('cafe, gym or transit');
  expect(venuePlaces(answers)).toBe(
    'at the cafe, at the gym and on your commute',
  );
  expect(venueNames({})).toBeUndefined();
  expect(joinList(['one'])).toBe('one');
  expect(joinList(['one', 'two'])).toBe('one and two');
});

it('plans the pace and the first reminder from the answers', () => {
  expect(planPace({ practice: 'one-a-day' })).toEqual({ week: 7, month: 30 });
  expect(planPace({ practice: 'few-a-week' })).toEqual({ week: 3, month: 12 });
  const slots = {
    morning: { on: false, time: { hour: 8, minute: 0 } },
    midday: { on: true, time: { hour: 12, minute: 30 } },
    evening: { on: true, time: { hour: 19, minute: 0 } },
  };
  expect(firstReminder({ reminderTimes: { remind: true, slots } })).toEqual({
    hour: 12,
    minute: 30,
  });
  expect(
    firstReminder({ reminderTimes: { remind: false, slots } }),
  ).toBeUndefined();
  expect(firstReminder({})).toBeUndefined();
});
