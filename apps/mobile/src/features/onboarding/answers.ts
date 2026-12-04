/**
 * Every onboarding question, keyed by the answer it stores. The labels are the
 * navy boards' copy. Screens read their options from here, the store
 * validates saved answers against it, and `OnboardingAnswers` is derived from
 * it, so a question is added in exactly one place.
 *
 * Answers stay on the phone (`OnboardingProvider` owns the storage).
 */

export type ChoiceOption = {
  readonly value: string;
  readonly label: string;
  /** A second, muted line under the label (JG 10, JG 11). */
  readonly detail?: string;
  /** A small green pill after the label, such as JG 39's "Recommended". */
  readonly badge?: string;
  /** Picking it clears every other pick, and any other pick clears it. */
  readonly exclusive?: true;
  /** Picking it opens a short optional text field under the row. */
  readonly writeIn?: { readonly placeholder: string; readonly label: string };
};

export const reminderSlots = ['morning', 'midday', 'evening'] as const;
export type ReminderSlot = (typeof reminderSlots)[number];
/** A local time of day, 24-hour. */
export type ReminderTime = { readonly hour: number; readonly minute: number };
export type ReminderSlots = {
  readonly [S in ReminderSlot]: {
    readonly on: boolean;
    readonly time: ReminderTime;
  };
};
/**
 * JG 37's daily reminder times. `remind` is false after "Not now". Nothing
 * schedules them yet: the reminder scheduler reads them in a later change.
 */
export type ReminderTimesAnswer = {
  readonly remind: boolean;
  readonly slots: ReminderSlots;
};

export type Question =
  | { readonly kind: 'single'; readonly options: readonly ChoiceOption[] }
  | { readonly kind: 'multi'; readonly options: readonly ChoiceOption[] }
  | {
      readonly kind: 'slider';
      readonly min: number;
      readonly max: number;
      /** Where the thumb starts, as drawn. Saved when the screen opens. */
      readonly initial: number;
      readonly captions: readonly [low: string, high: string];
    }
  | { readonly kind: 'text'; readonly maxLength: number }
  /** A calendar day, `YYYY-MM-DD`. */
  | { readonly kind: 'date' }
  | {
      readonly kind: 'reminders';
      /** The rows as drawn before the user changes them. */
      readonly suggested: ReminderSlots;
    };

export const writeInMaxLength = 80;

const sliderRange = { min: 0, max: 10, initial: 5 } as const;

export const questions = {
  // JG 5–6
  name: { kind: 'text', maxLength: 40 },
  // JG 7
  ageRange: {
    kind: 'single',
    options: [
      { value: '18-24', label: '18–24' },
      { value: '25-34', label: '25–34' },
      { value: '35-44', label: '35–44' },
      { value: '45-54', label: '45–54' },
      { value: '55-plus', label: '55+' },
    ],
  },
  // JG 9
  hopes: {
    kind: 'multi',
    options: [
      { value: 'partner', label: 'Find my dream partner' },
      { value: 'dating-life', label: 'An abundant dating life' },
      { value: 'confidence', label: 'Become more confident' },
      { value: 'social-skills', label: 'Improve my social skills' },
      { value: 'friends', label: 'Make more friends' },
    ],
  },
  // JG 10
  improve: {
    kind: 'multi',
    options: [
      { value: 'opener', label: 'What to say on the open' },
      { value: 'attraction', label: 'Creating attraction' },
      { value: 'anxiety', label: 'Dealing with approach anxiety' },
      { value: 'conversation', label: 'Not running out of things to say' },
      { value: 'groups', label: 'Approaching groups' },
      { value: 'texting', label: 'Texting' },
      {
        value: 'other',
        label: 'Other',
        detail: 'Tap to write your own',
        writeIn: { placeholder: 'Write your own', label: 'Your own' },
      },
    ],
  },
  // JG 11
  motivation: {
    kind: 'single',
    options: [
      {
        value: 'someone',
        label: 'A girl I’m interested in',
        detail: 'Gym, class, café',
      },
      {
        value: 'event',
        label: 'An event coming up',
        detail: 'A party, a wedding',
      },
      { value: 'travel', label: 'I’m about to go traveling' },
      { value: 'university', label: 'Starting university' },
      { value: 'moving', label: 'Moving to a new city' },
      { value: 'breakup', label: 'Just out of a relationship' },
      { value: 'better', label: 'I just want to get better' },
    ],
  },
  // JG 12
  learnedFrom: {
    kind: 'multi',
    options: [
      {
        value: 'books',
        label: 'Books',
        writeIn: {
          placeholder: 'Book title or author (optional)',
          label: 'Which books or authors',
        },
      },
      { value: 'youtube', label: 'YouTube' },
      { value: 'instagram', label: 'Instagram' },
      { value: 'tiktok', label: 'TikTok' },
      { value: 'in-person-coaching', label: 'In-person coaching' },
      { value: 'online-coaching', label: 'Online coaching' },
      { value: 'online-courses', label: 'Online courses' },
      { value: 'nothing', label: 'Nothing', exclusive: true },
    ],
  },
  // JG 13
  metBefore: {
    kind: 'multi',
    options: [
      { value: 'apps', label: 'Dating apps' },
      { value: 'social-circle', label: 'Through my social circle' },
      { value: 'work-school', label: 'Through work or school' },
      { value: 'nightlife', label: 'Going out to bars and clubs' },
      { value: 'singles-events', label: 'Singles events' },
      { value: 'hobby-groups', label: 'Hobby groups or classes' },
      { value: 'approaching', label: 'Approaching in public' },
      { value: 'matchmaking', label: 'Matchmaking' },
      { value: 'nothing', label: 'Nothing', exclusive: true },
      { value: 'other', label: 'Other' },
    ],
  },
  // JG 17
  recharge: {
    kind: 'slider',
    ...sliderRange,
    captions: ['By being alone', 'Being around people'],
  },
  // JG 18
  approachAnxiety: {
    kind: 'slider',
    ...sliderRange,
    captions: ['No anxiety', 'Very anxious'],
  },
  // JG 20. "None yet" hides JG 21–26 and JG 28.
  approachCount: {
    kind: 'single',
    options: [
      { value: 'none-yet', label: 'None yet' },
      { value: '1-5', label: '1–5' },
      { value: '6-20', label: '6–20' },
      { value: '21-50', label: '21–50' },
      { value: '51-100', label: '51–100' },
      { value: '100-plus', label: '100+' },
    ],
  },
  // JG 21
  approachOutcome: {
    kind: 'single',
    options: [
      { value: 'brushed-off', label: 'She brushes me off right away' },
      {
        value: 'wraps-up',
        label: 'She’s polite, but tries to wrap it up fast',
      },
      {
        value: 'interview',
        label: 'We keep talking, but it feels like an interview',
      },
      { value: 'friendly', label: 'It’s fun, but stays friendly' },
      { value: 'attraction', label: 'There’s clear attraction' },
    ],
  },
  // JG 22
  conversationLength: {
    kind: 'single',
    options: [
      { value: 'under-1', label: 'Under 1 minute' },
      { value: '1-5', label: '1–5 minutes' },
      { value: '5-15', label: '5–15 minutes' },
      { value: '15-30', label: '15–30 minutes' },
      { value: '30-plus', label: '30+ minutes' },
    ],
  },
  // JG 23. "Never" hides JG 24 and JG 26.
  askNumber: {
    kind: 'single',
    options: [
      { value: 'always', label: 'Always' },
      { value: 'sometimes', label: 'Sometimes' },
      { value: 'rarely', label: 'Rarely' },
      { value: 'never', label: 'Never' },
    ],
  },
  // JG 24. "Never" hides JG 26.
  numberSuccess: {
    kind: 'single',
    options: [
      { value: 'usually', label: 'Usually' },
      { value: 'sometimes', label: 'Sometimes' },
      { value: 'rarely', label: 'Rarely' },
      { value: 'never', label: 'Never' },
    ],
  },
  // JG 25
  askTiming: {
    kind: 'single',
    options: [
      { value: 'after-opener', label: 'Right after the opener' },
      { value: 'small-talk', label: 'After a little bit of small talk' },
      { value: 'longer', label: 'After a longer conversation' },
    ],
  },
  // JG 26
  afterNumber: {
    kind: 'single',
    options: [
      { value: 'no-texting', label: 'I don’t end up texting' },
      { value: 'no-reply', label: 'She doesn’t reply' },
      { value: 'fades', label: 'She responds a few times, then stops' },
      {
        value: 'goes-nowhere',
        label: 'We have a lengthy text exchange that leads nowhere',
      },
      { value: 'dates', label: 'I can usually get her on a date' },
    ],
  },
  // JG 27
  attraction: {
    kind: 'slider',
    ...sliderRange,
    captions: ['Not good', 'Very good'],
  },
  // JG 28
  groupComfort: {
    kind: 'slider',
    ...sliderRange,
    captions: ['Not comfortable', 'Very comfortable'],
  },
  // JG 29
  skillLevel: {
    kind: 'single',
    options: [
      { value: 'starting', label: 'Just starting out' },
      { value: 'getting-there', label: 'Getting there' },
      { value: 'pretty-good', label: 'Pretty good' },
      { value: 'advanced', label: 'Advanced' },
    ],
  },
  // JG 36. Values match the challenge venues, plus Transit.
  venues: {
    kind: 'multi',
    options: [
      { value: 'cafe', label: 'Cafe' },
      { value: 'gym', label: 'Gym' },
      { value: 'campus', label: 'Campus' },
      { value: 'streets', label: 'Streets' },
      { value: 'park', label: 'Park' },
      { value: 'bookstore', label: 'Bookstore' },
      { value: 'bars', label: 'Bars & Clubs' },
      { value: 'transit', label: 'Transit' },
    ],
  },
  // JG 37
  reminderTimes: {
    kind: 'reminders',
    suggested: {
      morning: { on: true, time: { hour: 8, minute: 0 } },
      midday: { on: false, time: { hour: 12, minute: 30 } },
      evening: { on: true, time: { hour: 19, minute: 0 } },
    },
  },
  // JG 38
  commitment: {
    kind: 'single',
    options: [
      { value: 'extremely', label: 'Extremely committed' },
      { value: 'very', label: 'Very committed' },
      { value: 'somewhat', label: 'Somewhat committed' },
      { value: 'a-little', label: 'A little committed' },
      { value: 'trying', label: 'Just trying it out' },
    ],
  },
  // JG 39. The deck plans one challenge a day, so the board's "1 to 5",
  // "5 to 10" and "10+ a day" are left out.
  practice: {
    kind: 'single',
    options: [
      { value: 'few-a-week', label: 'A few times a week' },
      { value: 'one-a-day', label: '1 a day', badge: 'Recommended' },
    ],
  },
  // JG 40. The day the user held to commit.
  committedOn: { kind: 'date' },
} as const satisfies Record<string, Question>;

export type Questions = typeof questions;
export type AnswerKey = keyof Questions;

type OptionValue<Q> = Q extends { options: readonly (infer O)[] }
  ? O extends { value: infer V extends string }
    ? V
    : never
  : never;

/** The values a choice question accepts. */
export type OptionValueOf<K extends AnswerKey> = OptionValue<Questions[K]>;

export type MultiAnswer<V extends string = string> = {
  readonly picks: readonly V[];
  /** Text typed under a picked `writeIn` option. Empty text is dropped. */
  readonly writeIns?: Partial<Record<V, string>>;
};

type AnswerOf<Q> = Q extends { kind: 'single' }
  ? OptionValue<Q>
  : Q extends { kind: 'multi' }
    ? MultiAnswer<OptionValue<Q>>
    : Q extends { kind: 'slider' }
      ? number
      : Q extends { kind: 'text' | 'date' }
        ? string
        : Q extends { kind: 'reminders' }
          ? ReminderTimesAnswer
          : never;

export type AnswerValue<K extends AnswerKey> = AnswerOf<Questions[K]>;
export type OnboardingAnswers = { readonly [K in AnswerKey]?: AnswerValue<K> };

export type ChoiceKey = {
  [K in AnswerKey]: Questions[K] extends { kind: 'single' | 'multi' }
    ? K
    : never;
}[AnswerKey];
export type SingleKey = {
  [K in AnswerKey]: Questions[K] extends { kind: 'single' } ? K : never;
}[AnswerKey];
export type MultiKey = {
  [K in AnswerKey]: Questions[K] extends { kind: 'multi' } ? K : never;
}[AnswerKey];
export type SliderKey = {
  [K in AnswerKey]: Questions[K] extends { kind: 'slider' } ? K : never;
}[AnswerKey];

export const answerKeys = Object.keys(questions) as AnswerKey[];

const day = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseMulti(
  options: readonly ChoiceOption[],
  raw: unknown,
): MultiAnswer | undefined {
  if (!isRecord(raw) || !Array.isArray(raw.picks)) return undefined;
  const known = new Map(options.map((option) => [option.value, option]));
  const picks: string[] = [];
  for (const pick of raw.picks) {
    if (typeof pick !== 'string' || !known.has(pick) || picks.includes(pick))
      return undefined;
    picks.push(pick);
  }
  if (picks.length > 1 && picks.some((pick) => known.get(pick)?.exclusive))
    return undefined;
  const writeIns: Record<string, string> = {};
  if (raw.writeIns !== undefined) {
    if (!isRecord(raw.writeIns)) return undefined;
    for (const [value, text] of Object.entries(raw.writeIns)) {
      if (
        typeof text !== 'string' ||
        text.length > writeInMaxLength ||
        !picks.includes(value) ||
        !known.get(value)?.writeIn
      )
        return undefined;
      if (text.trim()) writeIns[value] = text;
    }
  }
  return Object.keys(writeIns).length > 0 ? { picks, writeIns } : { picks };
}

function isTimeOfDay(value: unknown): value is ReminderTime {
  if (!isRecord(value)) return false;
  const { hour, minute } = value;
  return (
    typeof hour === 'number' &&
    Number.isInteger(hour) &&
    hour >= 0 &&
    hour <= 23 &&
    typeof minute === 'number' &&
    Number.isInteger(minute) &&
    minute >= 0 &&
    minute <= 59
  );
}

function parseReminderTimes(raw: unknown): ReminderTimesAnswer | undefined {
  if (!isRecord(raw) || typeof raw.remind !== 'boolean') return undefined;
  const rawSlots = raw.slots;
  if (!isRecord(rawSlots)) return undefined;
  const slots: Partial<Record<ReminderSlot, ReminderSlots[ReminderSlot]>> = {};
  for (const slot of reminderSlots) {
    const entry = rawSlots[slot];
    if (!isRecord(entry) || typeof entry.on !== 'boolean') return undefined;
    if (!isTimeOfDay(entry.time)) return undefined;
    const { hour, minute } = entry.time;
    slots[slot] = { on: entry.on, time: { hour, minute } };
  }
  return { remind: raw.remind, slots: slots as ReminderSlots };
}

function parseAnswer(question: Question, raw: unknown): unknown {
  switch (question.kind) {
    case 'single':
      return question.options.some((option) => option.value === raw)
        ? raw
        : undefined;
    case 'multi':
      return parseMulti(question.options, raw);
    case 'slider':
      return typeof raw === 'number' &&
        Number.isInteger(raw) &&
        raw >= question.min &&
        raw <= question.max
        ? raw
        : undefined;
    case 'text':
      return typeof raw === 'string' && raw.length <= question.maxLength
        ? raw
        : undefined;
    case 'date':
      return typeof raw === 'string' &&
        day.test(raw) &&
        !Number.isNaN(Date.parse(`${raw}T00:00:00Z`))
        ? raw
        : undefined;
    case 'reminders':
      return parseReminderTimes(raw);
  }
}

/**
 * Keeps each saved answer that still fits its question and drops the rest, so
 * an older or damaged save never reaches a screen or the score.
 */
export function parseAnswers(raw: unknown): OnboardingAnswers {
  if (!isRecord(raw)) return {};
  const answers: Record<string, unknown> = {};
  for (const key of answerKeys) {
    const value = parseAnswer(questions[key], raw[key]);
    if (value !== undefined) answers[key] = value;
  }
  return answers;
}

/**
 * The multi-choice tap: an exclusive option (Nothing) clears every other pick,
 * any other option clears an exclusive pick, and unpicking an option drops its
 * write-in text.
 */
export function togglePick<K extends MultiKey>(
  key: K,
  current: AnswerValue<K> | undefined,
  value: OptionValueOf<K>,
): AnswerValue<K> {
  const options: readonly ChoiceOption[] = questions[key].options;
  const exclusive = (pick: string) =>
    options.some((option) => option.value === pick && option.exclusive);
  const picks: readonly string[] = current?.picks ?? [];
  const next = picks.includes(value)
    ? picks.filter((pick) => pick !== value)
    : exclusive(value)
      ? [value]
      : [...picks.filter((pick) => !exclusive(pick)), value];
  const writeIns = Object.fromEntries(
    Object.entries(current?.writeIns ?? {}).filter(([pick]) =>
      next.includes(pick),
    ),
  );
  return (
    Object.keys(writeIns).length > 0
      ? { picks: next, writeIns }
      : { picks: next }
  ) as AnswerValue<K>;
}

/** Whether a question has an answer Continue can accept. */
export function isAnswered(answers: OnboardingAnswers, key: AnswerKey) {
  const value: unknown = answers[key];
  if (value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (isRecord(value) && Array.isArray(value.picks))
    return value.picks.length > 0;
  return true;
}
