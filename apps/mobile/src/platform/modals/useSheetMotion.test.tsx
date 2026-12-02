import { act, renderHook } from '@testing-library/react-native';
import { Animated, Easing } from 'react-native';
import { exitMotion, useSheetMotion } from './useSheetMotion';

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

async function mountMotion() {
  const onClose = jest.fn();
  const hook = await renderHook(() => useSheetMotion(true, onClose, false));
  return { onClose, hook };
}

async function settle() {
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
}

it.each([
  ['before the open starts', 0],
  ['while the open runs', 120],
])(
  'finishes a close that starts %s once, and a late show does not reopen it',
  async (_stage, openedFor) => {
    const timing = jest.spyOn(Animated, 'timing');
    try {
      const { onClose, hook } = await mountMotion();
      await act(async () => {
        if (openedFor > 0) {
          hook.result.current.open();
          jest.advanceTimersByTime(openedFor);
        }
        hook.result.current.close();
        // The modal's show and layout events may still arrive after a close.
        hook.result.current.open();
      });
      const slides = timing.mock.calls.map(([, config]) => config.toValue);
      expect(slides.at(-1)).not.toBe(0);
      await settle();
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(hook.result.current.backdropVisible).toBe(false);
      await hook.unmount();
    } finally {
      timing.mockRestore();
    }
  },
);

it('still opens when nothing closes it', async () => {
  const timing = jest.spyOn(Animated, 'timing');
  try {
    const { onClose, hook } = await mountMotion();
    await act(async () => {
      hook.result.current.open();
      hook.result.current.open();
    });
    await settle();
    expect(timing.mock.calls.map(([, config]) => config.toValue)).toEqual([0]);
    expect(onClose).not.toHaveBeenCalled();
    await hook.unmount();
  } finally {
    timing.mockRestore();
  }
});

/** The slide's speed at its start, in points per millisecond. */
function startSpeed(motion: ReturnType<typeof exitMotion>, distance: number) {
  const t = 0.001;
  return (motion.easing(t) * distance) / (t * motion.duration);
}

it('eases in over 220 ms from rest', () => {
  const motion = exitMotion(700);
  expect(motion.duration).toBe(220);
  expect(motion.easing(0.5)).toBe(Easing.in(Easing.cubic)(0.5));
});

it('starts the slide at a slower swipe speed and speeds up from there', () => {
  const motion = exitMotion(700, 1.5);
  expect(motion.duration).toBe(220);
  expect(startSpeed(motion, 700)).toBeCloseTo(1.5, 1);
  expect(motion.easing(1)).toBeCloseTo(1, 5);
  // It never runs backward or past the end.
  for (let t = 0.1; t < 1; t += 0.1)
    expect(motion.easing(t)).toBeGreaterThan(motion.easing(t - 0.1));
});

it('carries a faster swipe on at its own speed', () => {
  const motion = exitMotion(600, 4);
  expect(motion.duration).toBe(150);
  expect(motion.easing(0.5)).toBe(0.5);
  expect(exitMotion(200, 4).duration).toBe(120);
});

it('closes from a swipe through the same finish as any close', async () => {
  const timing = jest.spyOn(Animated, 'timing');
  try {
    const { onClose, hook } = await mountMotion();
    await act(async () => {
      hook.result.current.open();
      hook.result.current.closeFromSwipe({ from: 60, speed: 10 });
      hook.result.current.close();
    });
    const closes = timing.mock.calls.filter(([, c]) => c.toValue !== 0);
    expect(closes).toHaveLength(1);
    expect(closes[0]![1].easing!(0.5)).toBe(0.5);
    await settle();
    expect(onClose).toHaveBeenCalledTimes(1);
    await hook.unmount();
  } finally {
    timing.mockRestore();
  }
});
