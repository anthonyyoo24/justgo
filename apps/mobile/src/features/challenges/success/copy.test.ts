import { successMessage } from './copy';

it('thanks an opener for being followed through', () => {
  const line =
    'You followed through on your opener.\nTake a moment to enjoy it.';
  expect(successMessage({ challengeId: 'cafe-1', venue: 'cafe' })).toBe(line);
  expect(successMessage()).toBe(line);
});

// Board 2c (JG-Flow-O2-Success): "You did an approach at a cafe."
it.each([
  ['cafe', 'You did an approach at a cafe.'],
  ['streets', 'You did an approach on the street.'],
  ['gym', 'You did an approach at the gym.'],
  ['bars', 'You did an approach at a bar.'],
  ['campus', 'You did an approach on campus.'],
  ['transit', 'You did an approach on transit.'],
] as const)(
  'names the place of a logged %s approach, which has no opener',
  (venue, line) => {
    expect(successMessage({ venue })).toBe(
      `${line}\nTake a moment to enjoy it.`,
    );
  },
);
