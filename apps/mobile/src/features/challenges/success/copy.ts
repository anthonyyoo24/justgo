import type { Attempt, Venue } from '@justgo/contracts';

const where: Record<Venue, string> = {
  streets: 'on the street',
  park: 'at a park',
  gym: 'at the gym',
  cafe: 'at a cafe',
  bookstore: 'at a bookstore',
  bars: 'at a bar',
  campus: 'on campus',
  transit: 'on transit',
};

/**
 * Success's line under "That’s a win!", for an opener when no attempt is
 * given. A logged approach has no opener, so it names the place instead, as
 * board 2c does: "You did an approach at a cafe."
 */
export function successMessage(
  attempt?: Pick<Attempt, 'challengeId' | 'venue'>,
) {
  const done =
    attempt && attempt.challengeId === undefined
      ? `You did an approach ${where[attempt.venue]}.`
      : 'You followed through on your opener.';
  return `${done}\nTake a moment to enjoy it.`;
}
