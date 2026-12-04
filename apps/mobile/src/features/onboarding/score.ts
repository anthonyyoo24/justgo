import type { OnboardingAnswers, OptionValueOf, SingleKey } from './answers';

/**
 * The approach score on JG 32–33, computed on the phone from the quiz answers.
 * Nothing here leaves the phone.
 *
 * Formula:
 * - Each answer that feeds a dimension maps to 0–1, where 1 is the strongest
 *   reading (a slider is its value / 10, inverted for anxiety; a choice takes
 *   evenly spaced steps from its weakest option to its strongest).
 * - A missing answer counts as the neutral 0.5. That covers steps the quiz
 *   hid ("None yet" skips JG 21–26 and 28) and steps not answered yet.
 * - A dimension is the mean of its inputs as a percent, rounded and kept
 *   within 5–95, so no bar reads empty or full.
 * - The score out of 100 is the rounded mean of the four dimensions.
 * - The profile names the lowest dimension. A tie goes to the earlier one in
 *   the order the card lists them.
 */

export type DimensionKey = 'confidence' | 'flirting' | 'courage' | 'initiative';

export type Dimension = {
  readonly key: DimensionKey;
  readonly label: string;
  readonly percent: number;
};

export type ApproachScore = {
  /** Out of 100. */
  readonly score: number;
  /** In the card's order: Confidence, Flirting, Courage, Initiative. */
  readonly dimensions: readonly Dimension[];
  readonly lowest: DimensionKey;
  readonly profile: { readonly title: string; readonly body: string };
};

const neutral = 0.5;

/**
 * Evenly spaced steps from the first (weakest) value to the last. `order`
 * holds the question's options from weakest to strongest, and a typo fails
 * the typecheck.
 */
function ladder<K extends SingleKey>(
  value: OptionValueOf<K> | undefined,
  order: readonly OptionValueOf<K>[],
) {
  const index = value === undefined ? -1 : order.indexOf(value);
  return index < 0 ? neutral : index / (order.length - 1);
}

function slider(value: number | undefined, { inverted = false } = {}) {
  if (value === undefined) return neutral;
  const unit = Math.min(Math.max(value / 10, 0), 1);
  return inverted ? 1 - unit : unit;
}

function percent(inputs: readonly number[]) {
  const mean = inputs.reduce((sum, input) => sum + input, 0) / inputs.length;
  return Math.min(Math.max(Math.round(mean * 100), 5), 95);
}

const labels: Record<DimensionKey, string> = {
  confidence: 'Confidence',
  flirting: 'Flirting',
  courage: 'Courage',
  initiative: 'Initiative',
};

const profiles: Record<DimensionKey, ApproachScore['profile']> = {
  confidence: {
    title: 'You’re The Second-Guesser',
    body: 'You can start a conversation, then doubt it’s going well. Saying hi every day gives you proof that you belong in it.',
  },
  flirting: {
    title: 'You’re The Good Listener',
    body: 'Your conversations go well, but they stay friendly. Saying hi every day is how you learn to let your interest show.',
  },
  courage: {
    title: 'You’re The Overthinker',
    body: 'Your head talks you out of it before your feet move. That’s the part that changes fastest once you start saying hi every day.',
  },
  initiative: {
    title: 'You’re The Watcher',
    body: 'You notice her, then wait for the perfect moment. Saying hi every day makes any moment the right one.',
  },
};

export function approachScore(answers: OnboardingAnswers): ApproachScore {
  const inputs: Record<DimensionKey, readonly number[]> = {
    // JG 29 and JG 22: how far along he is and how long talks last.
    confidence: [
      ladder<'skillLevel'>(answers.skillLevel, [
        'starting',
        'getting-there',
        'pretty-good',
        'advanced',
      ]),
      ladder<'conversationLength'>(answers.conversationLength, [
        'under-1',
        '1-5',
        '5-15',
        '15-30',
        '30-plus',
      ]),
    ],
    // JG 27, 21, 24 and 26: attraction, how approaches go, numbers, dates.
    flirting: [
      slider(answers.attraction),
      ladder<'approachOutcome'>(answers.approachOutcome, [
        'brushed-off',
        'wraps-up',
        'interview',
        'friendly',
        'attraction',
      ]),
      ladder<'numberSuccess'>(answers.numberSuccess, [
        'never',
        'rarely',
        'sometimes',
        'usually',
      ]),
      ladder<'afterNumber'>(answers.afterNumber, [
        'no-texting',
        'no-reply',
        'fades',
        'goes-nowhere',
        'dates',
      ]),
    ],
    // JG 18 and JG 28: approach anxiety (inverted) and comfort with groups.
    courage: [
      slider(answers.approachAnxiety, { inverted: true }),
      slider(answers.groupComfort),
    ],
    // JG 20, 23 and 25: how often he approaches, asks, and how soon.
    initiative: [
      ladder<'approachCount'>(answers.approachCount, [
        'none-yet',
        '1-5',
        '6-20',
        '21-50',
        '51-100',
        '100-plus',
      ]),
      ladder<'askNumber'>(answers.askNumber, [
        'never',
        'rarely',
        'sometimes',
        'always',
      ]),
      ladder<'askTiming'>(answers.askTiming, [
        'longer',
        'small-talk',
        'after-opener',
      ]),
    ],
  };
  const dimensions = (Object.keys(labels) as DimensionKey[]).map((key) => ({
    key,
    label: labels[key],
    percent: percent(inputs[key]),
  }));
  const lowest = dimensions.reduce((low, dimension) =>
    dimension.percent < low.percent ? dimension : low,
  ).key;
  const score = Math.round(
    dimensions.reduce((sum, dimension) => sum + dimension.percent, 0) /
      dimensions.length,
  );
  return { score, dimensions, lowest, profile: profiles[lowest] };
}
