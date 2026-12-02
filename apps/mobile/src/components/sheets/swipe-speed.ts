/** How far back a swipe's speed is measured, in milliseconds. */
const speedWindow = 100;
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
