/** How far back a swipe's speed is measured, in milliseconds. */
const speedWindow = 100;
/** How far back the finger's speed as it lets go is measured. */
const releaseWindow = 32;
/**
 * The longest gap after the last move that still counts as the finger lifting
 * mid-swipe. The phone reports the lift about one frame after the last move,
 * at the same place, which reads as a stop that never happened.
 */
const liftLag = 34;
/** A swipe this fast (points per millisecond) and this long closes a sheet. */
const fastSwipeSpeed = 1;
const fastSwipeDistance = 30;

/**
 * Measures how fast a downward drag is moving over its last tenth of a second.
 * The release speed a phone reports reads the finger slowing as it lifts, and
 * on the owner's phone it was near zero or negative for drags down
 * (2026-12-02), so it cannot tell a fast swipe from a slow one.
 */
export function createSwipeSpeed(now: () => number = Date.now) {
  let samples: { at: number; dy: number }[] = [];
  return {
    reset() {
      samples = [];
    },
    /** Records where the finger is. Call it on each move and on release. */
    track(dy: number) {
      const at = now();
      samples.push({ at, dy });
      // Keep one sample from before the window, so the span covers all of it.
      while (samples.length > 2 && at - (samples[1]?.at ?? at) >= speedWindow)
        samples.shift();
    },
    /**
     * The finger's speed as it let go, over its last few moves, in points per
     * millisecond. A slide away that starts at it carries the swipe on. The
     * tenth-of-a-second `speed` includes the swipe's slow start and the lift,
     * so on the owner's phone it read 1.6 where the finger moved at 2.5 to 3.9,
     * and the sheet slowed and then sped up again (2026-12-02).
     */
    releaseSpeed() {
      const last = samples[samples.length - 1];
      const before = samples[samples.length - 2];
      const moves =
        last &&
        before &&
        last.dy === before.dy &&
        last.at - before.at <= liftLag
          ? samples.slice(0, -1)
          : samples;
      const end = moves[moves.length - 1];
      if (!end) return 0;
      const start =
        moves.findLast((sample) => end.at - sample.at >= releaseWindow) ??
        moves[0];
      if (!start || end.at <= start.at) return 0;
      return (end.dy - start.dy) / (end.at - start.at);
    },
    /** Points per millisecond over the window, positive downward. */
    speed() {
      const first = samples[0];
      const last = samples[samples.length - 1];
      if (!first || !last || last.at <= first.at) return 0;
      return (last.dy - first.dy) / (last.at - first.at);
    },
  };
}

/** True when a release ends a fast swipe down that closes a sheet. */
export function isFastSwipe(dy: number, speed: number) {
  return dy >= fastSwipeDistance && speed >= fastSwipeSpeed;
}
