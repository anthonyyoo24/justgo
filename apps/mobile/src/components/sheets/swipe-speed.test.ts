import { createSwipeSpeed, isFastSwipe } from './swipe-speed';

function tracker() {
  let time = 0;
  const swipe = createSwipeSpeed(() => time);
  return {
    swipe,
    at(ms: number, dy: number) {
      time = ms;
      swipe.track(dy);
    },
  };
}

it('measures the speed over the last tenth of a second', () => {
  const { swipe, at } = tracker();
  at(0, 0);
  at(400, 20);
  at(450, 60);
  at(500, 120);
  // The 400 sample is the last one from before the window, so 100 over 100.
  expect(swipe.speed()).toBe(1);
});

it('reads a finger held still before it lifts as slow', () => {
  const { swipe, at } = tracker();
  at(0, 0);
  at(40, 80);
  at(300, 80);
  expect(swipe.speed()).toBe(0);
});

it('reads no speed before two samples or after a reset', () => {
  const { swipe, at } = tracker();
  expect(swipe.speed()).toBe(0);
  at(0, 0);
  expect(swipe.speed()).toBe(0);
  at(10, 50);
  swipe.reset();
  expect(swipe.speed()).toBe(0);
});

// Moves logged on the owner's phone for a fast swipe that slowed (2026-12-02).
it('reads the speed the finger let go at, past the lift report', () => {
  const { swipe, at } = tracker();
  for (const [ms, dy] of [
    [0, 0],
    [18, 16],
    [24, 26],
    [33, 39],
    [41, 56],
    [50, 75],
    [58, 96],
    [66, 118],
    [74, 138],
    [86, 138],
  ] as const)
    at(ms, dy);
  expect(swipe.speed()).toBeLessThan(1.7);
  // From 41 to 74: 82 over 33.
  expect(swipe.releaseSpeed()).toBeCloseTo(82 / 33, 5);
});

it('reads a finger held still before it lifts as slow as it lets go', () => {
  const { swipe, at } = tracker();
  at(0, 0);
  at(40, 80);
  at(300, 80);
  expect(swipe.releaseSpeed()).toBe(0);
});

it('reads no release speed before two samples', () => {
  const { swipe, at } = tracker();
  expect(swipe.releaseSpeed()).toBe(0);
  at(0, 0);
  expect(swipe.releaseSpeed()).toBe(0);
});

it.each([
  [30, 1, true],
  [29, 3, false],
  [200, 0.99, false],
  [40, -2, false],
])('a release %d down at speed %d is a fast swipe: %s', (dy, speed, fast) => {
  expect(isFastSwipe(dy, speed)).toBe(fast);
});
