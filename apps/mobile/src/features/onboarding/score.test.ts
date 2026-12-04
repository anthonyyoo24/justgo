import type { OnboardingAnswers } from './answers';
import { approachScore } from './score';

const percents = (answers: OnboardingAnswers) =>
  Object.fromEntries(
    approachScore(answers).dimensions.map((d) => [d.key, d.percent]),
  );

it('reads a neutral 50 everywhere with no answers, and still names a profile', () => {
  const result = approachScore({});
  expect(result.score).toBe(50);
  expect(result.dimensions.map((d) => d.label)).toEqual([
    'Confidence',
    'Flirting',
    'Courage',
    'Initiative',
  ]);
  expect(result.dimensions.every((d) => d.percent === 50)).toBe(true);
  // A tie goes to the first dimension the card lists.
  expect(result.lowest).toBe('confidence');
  expect(result.profile.title).toBe('You’re The Second-Guesser');
});

it('scores each dimension from its answers, with missing ones neutral', () => {
  expect(
    percents({
      skillLevel: 'advanced',
      conversationLength: '30-plus',
      attraction: 10,
      approachOutcome: 'attraction',
      numberSuccess: 'usually',
      afterNumber: 'dates',
      approachAnxiety: 0,
      groupComfort: 10,
      approachCount: '100-plus',
      askNumber: 'always',
      askTiming: 'after-opener',
    }),
  ).toEqual({ confidence: 95, flirting: 95, courage: 95, initiative: 95 });

  expect(
    percents({
      skillLevel: 'starting',
      conversationLength: 'under-1',
      attraction: 0,
      approachOutcome: 'brushed-off',
      numberSuccess: 'never',
      afterNumber: 'no-texting',
      approachAnxiety: 10,
      groupComfort: 0,
      approachCount: 'none-yet',
      askNumber: 'never',
      askTiming: 'longer',
    }),
  ).toEqual({ confidence: 5, flirting: 5, courage: 5, initiative: 5 });

  // Anxiety 7 of 10 and no group answer: (0.3 + 0.5) / 2.
  expect(percents({ approachAnxiety: 7 }).courage).toBe(40);
  // "Getting there" is one step of three: (1/3 + 0.5) / 2.
  expect(percents({ skillLevel: 'getting-there' }).confidence).toBe(42);
});

it('averages the four dimensions and names the lowest one', () => {
  const result = approachScore({
    approachAnxiety: 9,
    groupComfort: 2,
    skillLevel: 'getting-there',
    attraction: 3,
  });
  expect(result.dimensions.map((d) => d.percent)).toEqual([42, 45, 15, 50]);
  expect(result.score).toBe(38);
  expect(result.lowest).toBe('courage');
  expect(result.profile.title).toBe('You’re The Overthinker');
});

it('gives a first-timer who skipped the approach steps a full card', () => {
  // "None yet" hides JG 21–26 and 28, so those count as neutral.
  const result = approachScore({
    approachCount: 'none-yet',
    approachAnxiety: 6,
    attraction: 5,
    skillLevel: 'starting',
  });
  expect(result.dimensions.map((d) => d.percent)).toEqual([25, 50, 45, 33]);
  expect(result.score).toBe(38);
  expect(result.lowest).toBe('confidence');
});

it('has a profile for every dimension', () => {
  const lowestBy = {
    confidence: { skillLevel: 'starting' },
    flirting: { attraction: 0 },
    courage: { groupComfort: 0 },
    initiative: { askNumber: 'never' },
  } as const;
  const titles = Object.entries(lowestBy).map(([key, answers]) => {
    const result = approachScore(answers);
    expect(result.lowest).toBe(key);
    return result.profile.title;
  });
  expect(new Set(titles).size).toBe(4);
});
