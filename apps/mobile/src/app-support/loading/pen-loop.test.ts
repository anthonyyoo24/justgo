import { finishDuration, penCycleMs, penFrame } from './pen-loop';

const whole = { g: 0, o: 0, cap: 1 };
const close = (frame: { g: number; o: number; cap: number }) => ({
  g: Number(frame.g.toFixed(3)),
  o: Number(frame.o.toFixed(3)),
  cap: Number(frame.cap.toFixed(3)),
});

it('starts and ends each cycle on the whole mark, the native splash frame', () => {
  for (const p of [0, 0.05, 0.1, 0.92, 0.96, 1])
    expect(close(penFrame(p))).toEqual(whole);
});

it('retracts the O first, then the G, and writes them back in the same order as board 5b', () => {
  // The O alone moves until 0.30, eased by cubic-bezier(.55,0,.25,1).
  const early = penFrame(0.25);
  expect(early.g).toBe(0);
  expect(early.o).toBeGreaterThan(0.5);
  expect(early.o).toBeLessThan(1);
  expect(penFrame(0.2).o).toBeLessThan(early.o);
  // Both are gone, and the bar's cap with them, between 0.48 and 0.52.
  expect(close(penFrame(0.5))).toEqual({ g: 1, o: 1, cap: 0 });
  // The G writes first and is whole by 0.70; the O is still coming back.
  expect(penFrame(0.6).o).toBe(1);
  expect(penFrame(0.6).g).toBeGreaterThan(penFrame(0.65).g);
  expect(penFrame(0.65).g).toBeLessThan(0.5);
  expect(close(penFrame(0.7))).toMatchObject({ g: 0, cap: 1 });
  expect(penFrame(0.8).o).toBeGreaterThan(0);
  expect(penFrame(0.8).o).toBeLessThan(1);
});

it('follows the CSS cubic-bezier easing at the middle of each stroke', () => {
  // cubic-bezier(x1,0,x2,1) with x1 + x2 = 1 is symmetric: half way is half done.
  expect(penFrame((0.3 + 0.48) / 2).g).toBeCloseTo(0.5, 3);
  expect(penFrame((0.52 + 0.7) / 2).g).toBeCloseTo(0.5, 3);
  // The O's curve is not symmetric: half way it is 68.56% done, as CSS draws it.
  expect(penFrame(0.25).o).toBeCloseTo(0.6856, 3);
});

it('hides the cap only while the O is fully retracted', () => {
  expect(penFrame(0.39).cap).toBe(1);
  expect(penFrame(0.3975).cap).toBeCloseTo(0.5, 5);
  expect(penFrame(0.405).cap).toBe(0);
  expect(penFrame(0.615).cap).toBe(0);
  expect(penFrame(0.6225).cap).toBeCloseTo(0.5, 5);
  expect(penFrame(0.63).cap).toBe(1);
  // The O has not started back before the cap returns.
  expect(penFrame(0.62).o).toBe(1);
});

it('hands off at once on a whole-mark frame and otherwise finishes the cycle at double speed', () => {
  expect(finishDuration(0)).toBe(0);
  expect(finishDuration(0.1)).toBe(0);
  expect(finishDuration(0.95)).toBe(0);
  expect(finishDuration(0.5)).toBe(penCycleMs / 4);
  expect(finishDuration(0.11)).toBeCloseTo(((1 - 0.11) * penCycleMs) / 2);
  expect(finishDuration(0.11)).toBeLessThanOrEqual(penCycleMs / 2);
});
