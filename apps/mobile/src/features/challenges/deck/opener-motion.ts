/**
 * The Openers page's motion. The boards draw only the resting page, so these
 * are the app's own timings: a skip lifts the opener away and the next one
 * rises from below, and an accept swells the opener as it fades into the
 * active view.
 */
export const openerMotion = {
  /** How long an opener takes to leave, in milliseconds. */
  leave: 220,
  /** How long the next opener takes to arrive, or a held one to return. */
  enter: 320,
  /** How long a released drag takes to settle back. */
  settle: 200,
  /** Where a skipped opener ends, in points above its place. */
  skipTo: -140,
  /** Where the next opener starts, in points below its place. */
  enterFrom: 56,
  /** How far an accepted opener swells as it fades. */
  acceptGrow: 1.06,
  /** The drag distance at which a dragged opener reaches its faintest. */
  fadeDistance: 220,
} as const;

export const openerRest = { lift: 0, fade: 1, grow: 1 } as const;

const skipDistance = 72;
const skipVelocity = 700;

/** Whether a released vertical drag skips: far enough up, or flicked up. */
export function swipedUp(translationY: number, velocityY: number) {
  'worklet';
  return (
    translationY <= -skipDistance ||
    (translationY < -16 && velocityY <= -skipVelocity)
  );
}
