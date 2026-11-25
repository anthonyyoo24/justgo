/**
 * The Openers page's motion. The boards draw only the resting page, so these
 * are the app's own timings: a skip lifts the opener away and the next one
 * rises from below, and an accept swells the opener as it fades into the
 * active view.
 */
export const openerMotion = {
  /** How long an opener takes to leave, in milliseconds. */
  leave: 220,
  /** The shortest leave after a fast flick, in milliseconds. */
  flickLeave: 120,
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

/** Whether a drag is far enough up that letting go skips at any speed. */
export function pastSkipLine(translationY: number) {
  'worklet';
  return translationY <= -skipDistance;
}

/** Whether a released vertical drag skips: far enough up, or flicked up. */
export function swipedUp(translationY: number, velocityY: number) {
  'worklet';
  return (
    pastSkipLine(translationY) ||
    (translationY < -16 && velocityY <= -skipVelocity)
  );
}

/** How much farther up a released opener travels as it leaves, in points. */
const releaseRun = 70;
/**
 * The released exit runs `Easing.out(Easing.quad)`, whose speed at the start
 * is twice its average, so it can pick up the finger's speed.
 */
export const releaseSlope = 2;

/**
 * Where a released skip goes and how long it takes. It continues up from
 * where the finger let go, at the finger's speed, so the opener never stops
 * or turns back before it leaves.
 */
export function releaseExit(translationY: number, velocityY: number) {
  'worklet';
  const to = Math.min(openerMotion.skipTo, translationY - releaseRun);
  const speed = -velocityY;
  const matched =
    speed > 0
      ? ((releaseSlope * (translationY - to)) / speed) * 1000
      : openerMotion.leave;
  const duration = Math.min(
    openerMotion.leave,
    Math.max(openerMotion.flickLeave, matched),
  );
  return { to, duration };
}
