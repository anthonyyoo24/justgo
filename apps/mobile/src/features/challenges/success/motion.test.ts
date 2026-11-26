import {
  embers,
  flameShape,
  raysPulse,
  raysTurn,
  streakMotionEnd,
  successMotionEnd,
  timeline,
} from './motion';

// The Success motion boards (navy and cream) loop over 5.6 s. Continue holds
// until 14.64% (820 ms), then rises 22 points into place by 22.14% (1240 ms),
// as the board says: "then Continue at 0.82 s".
it('raises Continue from 820 ms to 1240 ms, as both Success motion boards do', () => {
  const { action } = timeline;
  expect(action.start).toBe(820);
  expect(action.start + action.duration).toBe(1240);
  expect(action.at(819)).toBe(0);
  expect(action.at(1030)).toBeGreaterThan(0.5);
  expect(action.at(1240)).toBe(1);
});

// Board keyframe sMS1 keeps the rays turning 0.007 degrees a millisecond and
// breathing until the replay fade at 91.07% (5100 ms): 35.7 degrees there.
it('turns and breathes the rays until the boards start their replay fade', () => {
  expect(successMotionEnd).toBe(5100);
  expect(raysTurn.start + raysTurn.duration).toBe(5100);
  expect(raysTurn.at(5100)).toBeCloseTo(35.7);
  // At 73.75% (4130 ms) the board draws the rays at scale 0.9762.
  expect(raysPulse.start + raysPulse.duration).toBe(5100);
  expect(raysPulse.at(4130)).toBeCloseTo(0.9762, 3);
});

// The Streak motion boards loop over 6.4 s and fade for the replay from 92.19%
// (5900 ms). Their flame (gMKso, gMKsc) idles until then, and embers leave it
// from 820 ms to 4.4 s: 13 of them, the last at 4394 ms.
it('idles the streak flame until the boards start their replay fade', () => {
  expect(streakMotionEnd).toBe(5900);
  const rest = flameShape(0);
  expect(flameShape(4400).outer).not.toBe(rest.outer);
  expect(flameShape(5400).outer).not.toBe(rest.outer);
  expect(flameShape(5900)).toEqual(rest);
  expect(embers).toHaveLength(13);
  expect(embers.at(-1)!.start).toBeCloseTo(4394, 0);
});
