import { act, render } from '@testing-library/react-native';
import { Animated, StyleSheet } from 'react-native';
import { StreakBand } from './StreakBand';

let mockReduceMotion = false;
jest.mock('../../../platform/motion/motion', () => ({
  useReduceMotion: () => mockReduceMotion,
}));

const band = { start: '2026-11-16', row: 2, column: 1, length: 6 };
const shape = (screen: Awaited<ReturnType<typeof render>>) =>
  StyleSheet.flatten(
    screen.getByTestId('streak-band-2026-11-16', {
      includeHiddenElements: true,
    }).props.style,
  );
const width = (screen: Awaited<ReturnType<typeof render>>) =>
  parseFloat(String(shape(screen).width));
const days = (count: number) => ((count - 1) * 100) / 7;
const advance = async (ms: number) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
};

beforeEach(() => {
  jest.useFakeTimers();
  mockReduceMotion = false;
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it.each([true, false])(
  'draws the whole run on its first frame (visible: %s)',
  async (visible) => {
    const timing = jest.spyOn(Animated, 'timing');
    const screen = await render(<StreakBand band={band} visible={visible} />);
    expect(shape(screen).opacity).toBeUndefined();
    expect(width(screen)).toBeCloseTo(days(6));
    expect(timing).not.toHaveBeenCalled();
  },
);

it('draws the run in place when the screen comes back into view', async () => {
  const timing = jest.spyOn(Animated, 'timing');
  const screen = await render(<StreakBand band={band} visible={false} />);
  await screen.rerender(<StreakBand band={band} visible />);
  expect(width(screen)).toBeCloseTo(days(6));
  expect(timing).not.toHaveBeenCalled();
});

it('slides the end of a shown run to the day it gains or loses', async () => {
  const screen = await render(<StreakBand band={band} visible />);
  await screen.rerender(<StreakBand band={{ ...band, length: 7 }} visible />);
  await advance(20);
  expect(width(screen)).toBeGreaterThan(days(6));
  expect(width(screen)).toBeLessThan(days(7));
  await advance(400);
  expect(width(screen)).toBeCloseTo(days(7));
  await screen.rerender(<StreakBand band={band} visible />);
  await advance(20);
  expect(width(screen)).toBeGreaterThan(days(6));
  await advance(400);
  expect(width(screen)).toBeCloseTo(days(6));
});

it('jumps to a new length behind another tab, then shows it on return', async () => {
  const screen = await render(<StreakBand band={band} visible={false} />);
  await screen.rerender(
    <StreakBand band={{ ...band, length: 7 }} visible={false} />,
  );
  expect(width(screen)).toBeCloseTo(days(7));
  await screen.rerender(<StreakBand band={{ ...band, length: 7 }} visible />);
  expect(width(screen)).toBeCloseTo(days(7));
});

it('ends a slide at the new day when the screen is covered midway', async () => {
  const screen = await render(<StreakBand band={band} visible />);
  await screen.rerender(<StreakBand band={{ ...band, length: 7 }} visible />);
  await advance(20);
  await screen.rerender(
    <StreakBand band={{ ...band, length: 7 }} visible={false} />,
  );
  expect(width(screen)).toBeCloseTo(days(7));
});

it('jumps to a new length with Reduce Motion on', async () => {
  mockReduceMotion = true;
  const screen = await render(<StreakBand band={band} visible />);
  expect(width(screen)).toBeCloseTo(days(6));
  await screen.rerender(<StreakBand band={{ ...band, length: 7 }} visible />);
  expect(width(screen)).toBeCloseTo(days(7));
});
