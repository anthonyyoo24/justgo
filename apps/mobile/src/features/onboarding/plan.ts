import {
  questions,
  reminderSlots,
  type OnboardingAnswers,
  type OptionValueOf,
  type ReminderTime,
} from './answers';
import { approachScore } from './score';

/** The challenge's length in days, the one length the whole flow uses. */
export const challengeLength = 60;

const shortMonths = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;
const longMonths = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const pad = (value: number) => String(value).padStart(2, '0');

/** The phone's local calendar day at `ms`, as `YYYY-MM-DD`. */
export function localDay(ms: number): string {
  const date = new Date(ms);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parts(day: string) {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  return { year, month, date };
}

/** The calendar day `days` after `day`. */
export function addDays(day: string, days: number): string {
  const { year, month, date } = parts(day);
  const shifted = new Date(Date.UTC(year, month - 1, date + days));
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
}

/** "4 Dec 2026", as the JG 40 letter dates itself. */
export function shortDate(day: string): string {
  const { year, month, date } = parts(day);
  return `${date} ${shortMonths[month - 1] ?? ''} ${year}`;
}

/** "February 2, 2027", as JG 43 names the habit date. */
export function longDate(day: string): string {
  const { year, month, date } = parts(day);
  return `${longMonths[month - 1] ?? ''} ${date}, ${year}`;
}

/**
 * The day after the challenge's last day: the commitment day (today when
 * none is saved) plus the challenge's length.
 */
export function habitDay(answers: OnboardingAnswers, now: number): string {
  return addDays(answers.committedOn ?? localDay(now), challengeLength);
}

/** The trimmed name, or undefined when none was given. */
export function firstName(answers: OnboardingAnswers): string | undefined {
  const name = answers.name?.trim();
  return name ? name : undefined;
}

/** "a", "a and b", "a, b and c". */
export function joinList(items: readonly string[], last = 'and'): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} ${last} ${items.at(-1) ?? ''}`;
}

type Venue = OptionValueOf<'venues'>;
const venueOptions: readonly { value: Venue; label: string }[] =
  questions.venues.options;

/** The JG 36 picks, in the board's order. */
function pickedVenues(answers: OnboardingAnswers) {
  const picks: readonly string[] = answers.venues?.picks ?? [];
  return venueOptions.filter((option) => picks.includes(option.value));
}

/** "Cafe, Campus and Park" from the JG 36 labels, or undefined. */
export function venueNames(answers: OnboardingAnswers): string | undefined {
  const labels = pickedVenues(answers).map((option) => option.label);
  return labels.length > 0 ? joinList(labels) : undefined;
}

/** "cafe, campus or park", for JG 43's first plan line, or undefined. */
export function venueChoices(answers: OnboardingAnswers): string | undefined {
  const labels = pickedVenues(answers).map((option) =>
    option.label.toLowerCase(),
  );
  return labels.length > 0 ? joinList(labels, 'or') : undefined;
}

/** Where the JG 40 letter says the friends were made. */
const placePhrases: Record<Venue, string> = {
  cafe: 'at the cafe',
  gym: 'at the gym',
  campus: 'on campus',
  streets: 'out on the street',
  park: 'in the park',
  bookstore: 'at the bookstore',
  bars: 'at bars and clubs',
  transit: 'on your commute',
};

/** "at the cafe, on campus and in the park", or undefined with no picks. */
export function venuePlaces(answers: OnboardingAnswers): string | undefined {
  const places = pickedVenues(answers).map(
    (option) => placePhrases[option.value],
  );
  return places.length > 0 ? joinList(places) : undefined;
}

/** How many hellos JG 39's pace plans for week one and the first 30 days. */
export function planPace(answers: OnboardingAnswers) {
  return answers.practice === 'few-a-week'
    ? { week: 3, month: 12 }
    : { week: 7, month: 30 };
}

/** The first JG 37 reminder switched on, or undefined after Not now. */
export function firstReminder(
  answers: OnboardingAnswers,
): ReminderTime | undefined {
  const reminders = answers.reminderTimes;
  if (!reminders?.remind) return undefined;
  return reminderSlots
    .map((slot) => reminders.slots[slot])
    .find((slot) => slot.on)?.time;
}

/** "Courage, for The Overthinker": the lowest dimension and its profile. */
export function startWith(answers: OnboardingAnswers): string {
  const score = approachScore(answers);
  const lowest = score.dimensions.find(
    (dimension) => dimension.key === score.lowest,
  );
  const profile = score.profile.title.replace(/^You’re /, '');
  return `${lowest?.label ?? ''}, for ${profile}`;
}
