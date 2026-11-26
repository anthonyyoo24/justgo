/**
 * Board 5b's 2.4 s cycle. GO writes itself, holds, the pen retraces the O and
 * then the G back to where each started, and writes them again. Each cycle
 * starts and ends on the whole mark, the frame the native splash shows.
 * Every value below comes from the board's CSS keyframes, as a share of the
 * cycle.
 */
export const penCycleMs = 2400;

/** The opening hold ends when the O starts to retract. */
const oRetract = [0.1, 0.4] as const;
const oRewrite = [0.62, 0.92] as const;
const gRetract = [0.3, 0.48] as const;
const gRewrite = [0.52, 0.7] as const;
/** The bar's slanted end fades out once the O is gone and back just before it returns. */
const capOut = [0.39, 0.405] as const;
const capIn = [0.615, 0.63] as const;

export type PenFrame = {
  /** How much of each pen line is retracted, from 0 (whole) to 1 (gone). */
  g: number;
  o: number;
  cap: number;
};

/** CSS `cubic-bezier(x1, 0, x2, 1)`, solved for x by bisection. */
function cubicBezier(x1: number, x2: number, x: number) {
  'worklet';
  const curve = (t: number, a: number, b: number) =>
    3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
  let lo = 0;
  let hi = 1;
  let t = x;
  for (let i = 0; i < 24; i++) {
    t = (lo + hi) / 2;
    if (curve(t, x1, x2) < x) lo = t;
    else hi = t;
  }
  return curve(t, 0, 1);
}

function stroke(
  p: number,
  out: readonly [number, number],
  back: readonly [number, number],
  x1: number,
  x2: number,
) {
  'worklet';
  if (p <= out[0] || p >= back[1]) return 0;
  if (p < out[1]) return cubicBezier(x1, x2, (p - out[0]) / (out[1] - out[0]));
  if (p <= back[0]) return 1;
  return 1 - cubicBezier(x1, x2, (p - back[0]) / (back[1] - back[0]));
}

function fade(p: number, from: number, to: number) {
  'worklet';
  return Math.min(1, Math.max(0, (p - from) / (to - from)));
}

/** The frame at `p`, a share of the cycle from 0 to 1. */
export function penFrame(p: number): PenFrame {
  'worklet';
  return {
    o: stroke(p, oRetract, oRewrite, 0.55, 0.25),
    g: stroke(p, gRetract, gRewrite, 0.65, 0.35),
    cap: 1 - fade(p, capOut[0], capOut[1]) + fade(p, capIn[0], capIn[1]),
  };
}

/**
 * Milliseconds left to play at double speed before the loop can hand off on
 * the whole mark, or 0 when the current frame already is the whole mark.
 */
export function finishDuration(p: number) {
  'worklet';
  if (p <= oRetract[0] || p >= oRewrite[1]) return 0;
  return ((1 - p) * penCycleMs) / 2;
}
