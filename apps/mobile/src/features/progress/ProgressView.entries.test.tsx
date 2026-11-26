import { fireEvent, render, within } from '@testing-library/react-native';
import { Animated, StyleSheet } from 'react-native';

import type { ProgressEntry } from './types';
import { ProgressView } from './ProgressView';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../test-support/svg'),
);

jest.mock('expo-router', () => ({ Link: () => null }));
jest.mock('../../platform/motion/motion', () => ({
  useReduceMotion: () => false,
}));
jest.mock('./day-details/entries/useEntryMotion', () =>
  jest.requireActual('./day-details/entries/useEntryMotion.ts'),
);

import { month, entry, callbacks } from '../../../test-support/progress/view';

it('shows captured start times and the Paper day total without duration', async () => {
  const screen = await render(
    <ProgressView
      month="2026-09"
      data={month}
      selectedDate="2026-09-18"
      day={{
        date: '2026-09-18',
        totalReps: 2,
        entries: [
          entry('00000000-0000-4000-8000-000000000001', 'none'),
          entry('00000000-0000-4000-8000-000000000002', 'none'),
        ],
      }}
      {...callbacks()}
    />,
  );

  const rows = screen.getAllByTestId('entry-metadata-row', {
    includeHiddenElements: true,
  });
  const rings = screen.getAllByTestId('entry-ring', {
    includeHiddenElements: true,
  });
  expect(screen.getByText('2 reps')).toBeTruthy();
  expect(screen.queryByText(/4 min 4 sec total/)).toBeNull();
  expect(screen.queryByText('2 min 2 sec')).toBeNull();
  expect(
    screen.getByLabelText(
      'Rep 1. Say hello to someone. 9:15 AM. Venue: Streets. No feeling yet',
    ),
  ).toBeTruthy();
  expect(
    screen.queryByTestId('entry-stopwatch-icon', {
      includeHiddenElements: true,
    }),
  ).toBeNull();
  expect(rows).toHaveLength(2);
  expect(
    rings.map((ring) => within(ring).getByText(/\d/).props.children),
  ).toEqual([1, 2]);
  // The timeline joins each ring to the next, so the last entry has none.
  expect(
    screen.getAllByTestId('entry-timeline', { includeHiddenElements: true }),
  ).toHaveLength(1);
  for (const row of rows) {
    expect(row).toHaveStyle({ flexDirection: 'row', alignItems: 'center' });
  }
  expect(screen.queryByText(/◷|◴/)).toBeNull();
});

it('opens and hides saved reflections by tapping a row, keeping one open at a time', async () => {
  const entries: ProgressEntry[] = [
    {
      ...entry('first', 'submitted'),
      reflectionText: 'I felt more at ease with each try.',
    },
    entry('second', 'none'),
    {
      ...entry('third', 'submitted'),
      reflectionText: 'Saying hello felt easier the second time.',
    },
  ];
  const screen = await render(
    <ProgressView
      month="2026-09"
      data={month}
      selectedDate="2026-09-18"
      day={{
        date: '2026-09-18',
        totalReps: entries.length,
        entries,
      }}
      {...callbacks()}
    />,
  );
  expect(screen.getAllByText('View reflection')).toHaveLength(2);
  expect(screen.queryByText('Saved reflection')).toBeNull();

  const first = screen.getByRole('button', { name: /Rep 1.*View Reflection/ });
  expect(first.props.accessibilityState).toEqual({ expanded: false });
  await fireEvent.press(first);
  expect(
    screen.getByRole('button', { name: /Rep 1.*Hide Reflection/ }).props
      .accessibilityState,
  ).toEqual({ expanded: true });
  expect(screen.getByText(entries[0]!.reflectionText!)).toBeTruthy();
  expect(screen.getAllByText('Saved reflection')).toHaveLength(1);
  expect(screen.getAllByText('View reflection')).toHaveLength(1);

  await fireEvent.press(
    screen.getByRole('button', { name: /Rep 3.*View Reflection/ }),
  );
  expect(screen.queryByText(entries[0]!.reflectionText!)).toBeNull();
  expect(screen.getByText(entries[2]!.reflectionText!)).toBeTruthy();
  expect(
    screen.getByRole('button', { name: /Rep 1.*View Reflection/ }).props
      .accessibilityState,
  ).toEqual({ expanded: false });

  await fireEvent.press(
    screen.getByRole('button', { name: /Rep 3.*Hide Reflection/ }),
  );
  expect(screen.queryByText('Saved reflection')).toBeNull();
  expect(screen.queryByText(entries[2]!.reflectionText!)).toBeNull();
  expect(screen.getAllByText('View reflection')).toHaveLength(2);
});

it('uses the Paper plus for Add reflection and omits the saved row pencil', async () => {
  const edit = jest.fn();
  const screen = await render(
    <ProgressView
      month="2026-09"
      data={month}
      selectedDate="2026-09-18"
      day={{
        date: '2026-09-18',
        totalReps: 2,
        entries: [
          {
            ...entry('addable', 'submitted'),
            feeling: 'a_little_better',
          },
          {
            ...entry('saved', 'submitted'),
            reflectionText: 'A saved reflection.',
          },
        ],
      }}
      onEditReflection={edit}
      {...callbacks()}
    />,
  );
  const add = screen.getByRole('button', { name: /Rep 1.*Add reflection/ });
  const plus = screen.getByTestId('add-reflection-icon', {
    includeHiddenElements: true,
  });
  // Board D2 draws a 14pt plus on a 24 grid.
  expect(plus.props.width).toBe(14);
  expect(plus.props.height).toBe(14);
  expect(plus.props.viewBox).toBe('0 0 24 24');
  expect(plus.props['aria-hidden']).toBe(true);
  expect(plus.queryAll((node) => node.type === 'Path')[0]!.props.d).toBe(
    'M12 5v14M5 12h14',
  );
  expect(
    add.queryAll((node) => node.props.testID === 'edit-reflection-pencil'),
  ).toHaveLength(0);
  expect(
    screen
      .getByRole('button', { name: /Rep 2.*View Reflection/ })
      .queryAll((node) => node.props.testID === 'edit-reflection-pencil'),
  ).toHaveLength(0);
  await fireEvent.press(add);
  expect(edit).toHaveBeenCalledWith('addable');
});

it('shows the pencil inside the Edit action and opens the selected saved reflection', async () => {
  const edit = jest.fn();
  const screen = await render(
    <ProgressView
      month="2026-09"
      data={month}
      selectedDate="2026-09-18"
      day={{
        date: '2026-09-18',
        totalReps: 1,
        entries: [
          {
            ...entry('editable', 'submitted'),
            reflectionText: 'A saved reflection.',
          },
        ],
      }}
      onEditReflection={edit}
      {...callbacks()}
    />,
  );
  await fireEvent.press(
    screen.getByRole('button', { name: /View Reflection/ }),
  );
  const action = screen.getByRole('button', { name: 'Edit reflection' });
  // Board D2 draws the pencil 13pt on a 24 grid.
  const pencil = within(action).getByTestId('edit-reflection-pencil', {
    includeHiddenElements: true,
  });
  expect([
    pencil.props.width,
    pencil.props.height,
    pencil.props.viewBox,
  ]).toEqual([13, 13, '0 0 24 24']);
  expect(pencil.props['aria-hidden']).toBe(true);
  await fireEvent.press(action);
  expect(edit).toHaveBeenCalledWith('editable');
});

it('animates the saved reflection both into and out of the row', async () => {
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue({
    start: jest.fn(),
    stop: jest.fn(),
  } as unknown as ReturnType<typeof Animated.timing>);
  try {
    const screen = await render(
      <ProgressView
        month="2026-09"
        data={month}
        selectedDate="2026-09-18"
        day={{
          date: '2026-09-18',
          totalReps: 1,
          entries: [
            {
              ...entry('first', 'submitted'),
              reflectionText: 'I felt more at ease with each try.',
            },
          ],
        }}
        {...callbacks()}
      />,
    );
    expect(
      screen.queryByTestId('entry-details-content', {
        includeHiddenElements: true,
      }),
    ).toBeNull();
    await fireEvent.press(
      screen.getByRole('button', { name: /View Reflection/ }),
    );
    const content = screen.getByTestId('entry-details-content', {
      includeHiddenElements: true,
    });
    expect(StyleSheet.flatten(content.parent?.props.style)).toMatchObject({
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
    });
    timing.mockClear();
    await fireEvent(content, 'layout', {
      nativeEvent: { layout: { height: 72 } },
    });
    expect(timing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 1, useNativeDriver: false }),
    );
    timing.mockClear();

    await fireEvent.press(
      screen.getByRole('button', { name: /Hide Reflection/ }),
    );
    expect(timing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 0, useNativeDriver: false }),
    );
  } finally {
    timing.mockRestore();
  }
});

it('omits reflection controls for empty text or absent submitted reflections', async () => {
  const entries: ProgressEntry[] = [
    entry('no-text', 'submitted'),
    { ...entry('empty', 'submitted'), reflectionText: '' },
    { ...entry('whitespace', 'submitted'), reflectionText: ' \n ' },
    { ...entry('absent-1', 'none'), reflectionText: 'Not submitted yet' },
    { ...entry('absent-2', 'none'), reflectionText: 'Not submitted' },
  ];
  const screen = await render(
    <ProgressView
      month="2026-09"
      data={month}
      selectedDate="2026-09-18"
      day={{
        date: '2026-09-18',
        totalReps: entries.length,
        entries,
      }}
      {...callbacks()}
    />,
  );

  expect(screen.queryByTestId('reflection-action')).toBeNull();
  expect(screen.queryByRole('button', { name: /^Rep / })).toBeNull();
  await fireEvent.press(screen.getByLabelText(/^Rep 1\./));
  expect(screen.queryByText('Saved reflection')).toBeNull();
  expect(screen.queryByText('Hide reflection')).toBeNull();
});

it('shows a recorded feeling as a face chip and a missing one as a dashed chip', async () => {
  const screen = await render(
    <ProgressView
      month="2026-09"
      data={month}
      selectedDate="2026-09-18"
      day={{
        date: '2026-09-18',
        totalReps: 2,
        entries: [
          {
            ...entry('00000000-0000-4000-8000-000000000001', 'submitted'),
            feeling: 'a_little_better',
          },
          entry('00000000-0000-4000-8000-000000000002', 'none'),
        ],
      }}
      {...callbacks()}
    />,
  );

  const ratings = screen.getAllByTestId('entry-feeling', {
    includeHiddenElements: true,
  });
  expect(ratings).toHaveLength(2);
  for (const rating of ratings) {
    expect(rating).toHaveStyle({ flexDirection: 'row', alignItems: 'center' });
  }
  expect(within(ratings[0]!).getByText('A little bit better')).toBeTruthy();
  expect(within(ratings[1]!).getByText('No feeling yet')).toBeTruthy();
  expect(ratings[1]).toHaveStyle({ borderStyle: 'dashed' });
  const emptyCircle = screen.getByTestId('empty-feeling-circle', {
    includeHiddenElements: true,
  });
  expect(emptyCircle.props.width).toBe(20);
  expect(emptyCircle.props.height).toBe(20);
  expect(
    emptyCircle.queryAll((node) => node.type === 'Circle')[0]!.props
      .strokeDasharray,
  ).toBe('2.2 2.2');
  expect(
    emptyCircle.queryAll((node) => node.type === 'Circle')[0]!.props.r,
  ).toBe('9.25');
  expect(screen.queryByText('Not\nrecorded')).toBeNull();
});
