import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { ProgressView } from './ProgressView';
import { month, callbacks } from '../../../test-support/progress/view';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../test-support/svg'),
);
jest.mock('expo-router', () => ({ Link: () => null }));
// Motion stays on here: the case is about what a moving screen shows first.
jest.mock('../../platform/motion/motion', () => ({
  useReduceMotion: () => false,
}));
jest.mock('./day-details/entries/useEntryMotion', () =>
  jest.requireActual('./day-details/entries/useEntryMotion.ts'),
);

const november = {
  ...month,
  month: '2026-11',
  today: '2026-11-21',
  days: [2, 3, 5, 9, 10, 11, 16, 17, 18, 19, 20, 21].map((day) => ({
    date: `2026-11-${String(day).padStart(2, '0')}`,
    reps: 1,
  })),
};
const runs = [
  ['2026-11-02', 2],
  ['2026-11-05', 1],
  ['2026-11-09', 3],
  ['2026-11-16', 6],
] as const;
const band = (screen: Awaited<ReturnType<typeof render>>, start: string) =>
  StyleSheet.flatten(
    screen.getByTestId(`streak-band-${start}`, { includeHiddenElements: true })
      .props.style,
  );
const expectDrawn = (screen: Awaited<ReturnType<typeof render>>) => {
  for (const [start, days] of runs) {
    const shape = band(screen, start);
    expect(shape.opacity ?? 1).toBe(1);
    expect(parseFloat(String(shape.width))).toBeCloseTo(((days - 1) * 100) / 7);
  }
};

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

// Anthony's phone note: coming to Progress from Openers showed past active
// days without their pill, which then animated in.
it('draws every past active day in its pill on the first frame Progress is focused', async () => {
  const props = {
    month: '2026-11',
    data: november,
    selectedDate: null,
    ...callbacks(),
  };
  // The tab mounts behind Openers, then comes into view with no time passing.
  const screen = await render(<ProgressView {...props} focused={false} />);
  expectDrawn(screen);
  await screen.rerender(<ProgressView {...props} focused />);
  expectDrawn(screen);
  // Leaving again keeps the pills, so the next return shows them too.
  await screen.rerender(<ProgressView {...props} focused={false} />);
  await screen.rerender(<ProgressView {...props} focused />);
  expectDrawn(screen);
});

it('draws the pills on the first render when Progress opens focused', async () => {
  const screen = await render(
    <ProgressView
      month="2026-11"
      data={november}
      selectedDate={null}
      focused
      {...callbacks()}
    />,
  );
  expectDrawn(screen);
});
