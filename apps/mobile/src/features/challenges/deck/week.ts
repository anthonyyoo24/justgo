export type WeekDay = {
  date: string;
  /** Three-letter weekday, as the week row prints it. */
  weekday: string;
  dayOfMonth: number;
  done: boolean;
  today: boolean;
  future: boolean;
};

const weekdays = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
const noon = (date: string) => Date.parse(`${date}T12:00:00Z`);
const shift = (date: string, days: number) =>
  new Date(noon(date) + days * 86_400_000).toISOString().slice(0, 10);

/** The Sunday-to-Saturday dates of the week holding `today`, a local date. */
export function weekDates(today: string): string[] {
  const sunday = shift(today, -new Date(noon(today)).getUTCDay());
  return weekdays.map((_, index) => shift(sunday, index));
}

export function challengeWeek(
  today: string,
  activeDates: ReadonlySet<string>,
): WeekDay[] {
  const sunday = weekDates(today)[0] ?? today;
  return weekdays.map((weekday, index) => {
    const date = shift(sunday, index);
    return {
      date,
      weekday,
      dayOfMonth: Number(date.slice(8, 10)),
      done: activeDates.has(date),
      today: date === today,
      future: date > today,
    };
  });
}

export function weekDayLabel(day: WeekDay) {
  const name = `${day.weekday} ${day.dayOfMonth}`;
  if (day.today)
    return day.done ? `${name}, today, went out` : `${name}, today`;
  if (day.future) return name;
  return day.done ? `${name}, went out` : `${name}, no challenge`;
}
