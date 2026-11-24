import { act, render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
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
  jest.useRealTimers();
});

it('fades in and grows from its first day, one row after the row above', async () => {
  const screen = await render(<StreakBand band={band} play />);
  expect(shape(screen)).toMatchObject({ width: '0%', opacity: 0 });
  // Row 2 waits two 60ms steps before it starts.
  await advance(100);
  expect(shape(screen)).toMatchObject({ width: '0%', opacity: 0 });
  await advance(150);
  const growing = shape(screen);
  expect(Number(growing.opacity)).toBeGreaterThan(0);
  expect(parseFloat(String(growing.width))).toBeGreaterThan(0);
  expect(parseFloat(String(growing.width))).toBeLessThan((5 * 100) / 7);
  await advance(600);
  expect(shape(screen).opacity).toBe(1);
  expect(parseFloat(String(shape(screen).width))).toBeCloseTo((5 * 100) / 7);
});

it('slides the end of a shown run to the day it gains without fading again', async () => {
  const screen = await render(<StreakBand band={band} play />);
  await advance(1000);
  await screen.rerender(<StreakBand band={{ ...band, length: 7 }} play />);
  await advance(20);
  expect(shape(screen).opacity).toBe(1);
  expect(parseFloat(String(shape(screen).width))).toBeGreaterThan(
    (5 * 100) / 7,
  );
  await advance(400);
  expect(parseFloat(String(shape(screen).width))).toBeCloseTo((6 * 100) / 7);
});

it('hides while the screen is covered so the run appears again on return', async () => {
  const screen = await render(<StreakBand band={band} play />);
  await advance(1000);
  await screen.rerender(<StreakBand band={band} play={false} />);
  expect(shape(screen)).toMatchObject({ width: '0%', opacity: 0 });
  await screen.rerender(<StreakBand band={band} play />);
  await advance(1000);
  expect(shape(screen).opacity).toBe(1);
});

it('draws the joined run at once with Reduce Motion on', async () => {
  mockReduceMotion = true;
  const screen = await render(<StreakBand band={band} play />);
  expect(shape(screen).opacity).toBe(1);
  expect(parseFloat(String(shape(screen).width))).toBeCloseTo((5 * 100) / 7);
  await screen.rerender(<StreakBand band={band} play={false} />);
  expect(shape(screen).opacity).toBe(1);
});
