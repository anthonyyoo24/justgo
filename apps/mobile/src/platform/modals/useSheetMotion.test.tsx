import { act, renderHook } from '@testing-library/react-native';
import { Animated } from 'react-native';
import { useSheetMotion } from './useSheetMotion';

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
