import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { Animated, StyleSheet } from 'react-native';

import { themes } from '../../theme/palettes';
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

it('opens only active days and shows empty circles for attempts without submitted feedback', async () => {
  const actions = callbacks();
  const screen = await render(
    <ProgressView
      month="2026-09"
      data={month}
      selectedDate={null}
      {...actions}
    />,
  );
  await fireEvent.press(
    screen.getByRole('button', { name: 'Friday, September 18, 2 reps' }),
  );
  expect(actions.onOpenDay).toHaveBeenCalledWith('2026-09-18');
  expect(
    screen.queryByRole('button', { name: /Saturday, September 19/ }),
  ).toBeNull();
  await screen.rerender(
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
      {...actions}
    />,
  );
  expect(
    screen.getAllByTestId('empty-feeling-circle', {
      includeHiddenElements: true,
    }),
  ).toHaveLength(2);
  expect(screen.queryByText('Not\nrecorded')).toBeNull();
  expect(screen.queryByText('Saved reflection')).toBeNull();
  await fireEvent.press(
    screen.getAllByRole('button', { name: 'Close day details' })[0]!,
  );
  await waitFor(() => expect(actions.onCloseDay).toHaveBeenCalledTimes(1));
});

it('shows a full-screen backdrop while only the day sheet slides', async () => {
  const screen = await render(
    <ProgressView
      month="2026-09"
      data={month}
      selectedDate="2026-09-18"
      {...callbacks()}
    />,
  );

  expect(
    screen.container.queryAll((node) => node.type === 'Modal')[0]!.props
      .animationType,
  ).toBe('none');
  expect(
    screen.getByTestId('day-sheet-backdrop', {
      includeHiddenElements: true,
    }),
  ).toHaveStyle({
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  });
  const panelStyle = StyleSheet.flatten(
    screen.getByTestId('day-sheet-panel').props.style,
  );
  expect(panelStyle.transform[0]).toHaveProperty('translateY');
});

// The sheet cases below count Animated.timing calls. They keep the calendar
// unfocused, so a joined-day band that changes jumps and only the sheet animates.
it.each(['layout', 'show'])(
  'starts on %s and ignores repeated layout/show events midway through opening',
  async (firstEvent) => {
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
          focused={false}
          {...callbacks()}
        />,
      );
      expect(timing).not.toHaveBeenCalled();

      const layout = async () =>
        await fireEvent(screen.getByTestId('day-sheet-panel'), 'layout', {
          nativeEvent: { layout: { x: 0, y: 514, width: 402, height: 360 } },
        });
      if (firstEvent === 'layout') await layout();
      else
        await fireEvent(
          screen.container.queryAll((node) => node.type === 'Modal')[0]!,
          'show',
        );
      expect(timing).toHaveBeenCalledTimes(1);
      const offset = timing.mock.calls[0]![0] as Animated.Value;
      let observedOffset = 0;
      const listener = offset.addListener(({ value }) => {
        observedOffset = value;
      });

      await act(() => offset.setValue(300));
      await layout();
      await fireEvent(
        screen.container.queryAll((node) => node.type === 'Modal')[0]!,
        'show',
      );
      expect(timing).toHaveBeenCalledTimes(1);
      expect(observedOffset).toBe(300);

      await act(() => offset.setValue(0));
      await layout();
      await fireEvent(
        screen.container.queryAll((node) => node.type === 'Modal')[0]!,
        'show',
      );
      expect(timing).toHaveBeenCalledTimes(1);
      expect(observedOffset).toBe(0);
      offset.removeListener(listener);
    } finally {
      timing.mockRestore();
    }
  },
);

it('keeps the current slide when day data arrives and a show event arrives during closing', async () => {
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue({
    start: jest.fn(),
    stop: jest.fn(),
  } as unknown as ReturnType<typeof Animated.timing>);
  try {
    const actions = callbacks();
    const screen = await render(
      <ProgressView
        month="2026-09"
        data={month}
        selectedDate="2026-09-18"
        focused={false}
        dayLoading
        {...actions}
      />,
    );
    await fireEvent(
      screen.container.queryAll((node) => node.type === 'Modal')[0]!,
      'show',
    );
    const offset = timing.mock.calls[0]![0] as Animated.Value;
    const reset = jest.spyOn(offset, 'setValue');
    await screen.rerender(
      <ProgressView
        month="2026-09"
        data={month}
        selectedDate="2026-09-18"
        focused={false}
        day={{
          date: '2026-09-18',
          totalReps: 1,
          entries: [entry('one', 'none')],
        }}
        {...actions}
      />,
    );
    expect(timing).toHaveBeenCalledTimes(1);
    expect(reset).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId('day-sheet-panel'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 192, width: 402, height: 682 } },
    });
    expect(timing).toHaveBeenCalledTimes(1);
    expect(reset).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('day-sheet-backdrop'));
    expect(timing).toHaveBeenCalledTimes(2);
    expect(timing.mock.calls[1]![1]).toMatchObject({ duration: 220 });
    await fireEvent(
      screen.container.queryAll((node) => node.type === 'Modal')[0]!,
      'show',
    );
    expect(timing).toHaveBeenCalledTimes(2);
    expect(reset).not.toHaveBeenCalled();
    reset.mockRestore();
  } finally {
    timing.mockRestore();
  }
});

it('starts a fresh slide for each active day and when reopening the same day', async () => {
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue({
    start: jest.fn(),
    stop: jest.fn(),
  } as unknown as ReturnType<typeof Animated.timing>);
  try {
    const actions = callbacks();
    const view = (selectedDate: string | null) => (
      <ProgressView
        month="2026-09"
        data={month}
        selectedDate={selectedDate}
        focused={false}
        {...actions}
      />
    );
    const screen = await render(view(null));
    expect(
      screen.container.queryAll((node) => node.type === 'Modal'),
    ).toHaveLength(0);
    expect(timing).not.toHaveBeenCalled();
    for (const [index, date] of [
      '2026-09-27',
      '2026-09-28',
      '2026-09-29',
      '2026-09-27',
    ].entries()) {
      await screen.rerender(view(date));
      expect(timing).toHaveBeenCalledTimes(index);
      await fireEvent(
        screen.container.queryAll((node) => node.type === 'Modal')[0]!,
        'show',
      );
      await fireEvent(
        screen.container.queryAll((node) => node.type === 'Modal')[0]!,
        'show',
      );
      expect(timing).toHaveBeenCalledTimes(index + 1);
      await screen.rerender(view(null));
    }
    const values = timing.mock.calls.map(([value]) => value);
    expect(new Set(values).size).toBe(4);
  } finally {
    timing.mockRestore();
  }
});

it('centers the date heading on one line above the entry list', async () => {
  const screen = await render(
    <ProgressView
      month="2026-09"
      data={month}
      selectedDate="2026-09-30"
      day={{
        date: '2026-09-30',
        totalReps: 2,
        entries: [],
      }}
      {...callbacks()}
    />,
  );

  const title = screen.getByRole('header', {
    name: 'Wednesday, September 30',
  });
  expect(title.props.children).toBe('Wednesday, September 30');
  // Anthony: the date stays on one line at full size. It never shrinks to fit,
  // and Dynamic Type grows it only as far as the longest date still fits a 375
  // wide phone.
  expect(title.props.numberOfLines).toBe(1);
  expect(title.props.adjustsFontSizeToFit).toBeUndefined();
  expect(title.props.minimumFontScale).toBeUndefined();
  expect(title.props.maxFontSizeMultiplier).toBe(1.15);
  // With no close button, the date spans the sheet's full content width.
  expect(
    StyleSheet.flatten(screen.getByTestId('day-title-text-layer').props.style),
  ).toEqual({ marginTop: -6 });
  // Anthony: the date is 4pt bigger than board D2's 19.
  expect(title).toHaveStyle({
    fontSize: 23,
    lineHeight: 27,
    textAlign: 'center',
  });
  expect(
    screen.queryByTestId('day-title-underline-layer', {
      includeHiddenElements: true,
    }),
  ).toBeNull();
  expect(screen.getByText('2 reps')).toBeTruthy();
  const entryList = screen.getByTestId('day-sheet-entry-list');
  // The divider's bottom margin is inside the measured header, so the sheet
  // geometry still fits the content while the first entry sits 20 below it.
  expect(screen.getByTestId('day-sheet-divider')).toHaveStyle({
    marginBottom: 8,
  });
  expect(entryList).toHaveStyle({ marginTop: 12 });
  // The top edge is drawn over the panel, so it adds no height to the sheet.
  expect(
    StyleSheet.flatten(screen.getByTestId('day-sheet-panel').props.style),
  ).not.toHaveProperty('borderTopWidth');
  expect(
    screen.getByTestId('day-sheet-edge', { includeHiddenElements: true }),
  ).toHaveStyle({ position: 'absolute', borderTopWidth: 1 });
  expect(
    StyleSheet.flatten(entryList.props.contentContainerStyle),
  ).toMatchObject({
    paddingRight: 0,
    paddingBottom: 0,
  });
});

it('clears the backdrop immediately when the sheet close button is pressed', async () => {
  const actions = callbacks();
  const screen = await render(
    <ProgressView
      month="2026-09"
      data={month}
      selectedDate="2026-09-18"
      {...actions}
    />,
  );
  const backdrop = screen.getByTestId('day-sheet-backdrop', {
    includeHiddenElements: true,
  });
  expect(backdrop).toHaveStyle({
    backgroundColor: themes.dark.colors.groundSheet.scrim,
  });

  await fireEvent.press(screen.getByTestId('day-sheet-backdrop'));
  expect(backdrop).toHaveStyle({ backgroundColor: 'transparent' });
  expect(actions.onCloseDay).not.toHaveBeenCalled();
  await waitFor(() => expect(actions.onCloseDay).toHaveBeenCalledTimes(1));
  await screen.rerender(
    <ProgressView
      month="2026-09"
      data={month}
      selectedDate={null}
      {...actions}
    />,
  );
  await screen.rerender(
    <ProgressView
      month="2026-09"
      data={month}
      selectedDate="2026-09-27"
      {...actions}
    />,
  );
  expect(
    screen.getByTestId('day-sheet-backdrop', { includeHiddenElements: true }),
  ).toHaveStyle({ backgroundColor: themes.dark.colors.groundSheet.scrim });
});

it('keeps a past active day ringed while its details sheet is open', async () => {
  const screen = await render(
    <ProgressView
      month="2026-09"
      data={{
        ...month,
        days: [
          { date: '2026-09-18', reps: 2 },
          { date: '2026-09-27', reps: 1 },
        ],
      }}
      selectedDate="2026-09-18"
      {...callbacks()}
    />,
  );

  const pastDay = screen.getByLabelText('Friday, September 18, 2 reps', {
    includeHiddenElements: true,
  });
  const today = screen.getByLabelText('Sunday, September 27, today, 1 rep', {
    includeHiddenElements: true,
  });
  const navy = themes.dark.colors;
  expect(
    screen.getByTestId('streak-band-pill-2026-09-18', {
      includeHiddenElements: true,
    }),
  ).toHaveStyle({
    backgroundColor: navy.chip,
    borderColor: navy.ring,
  });
  expect(pastDay).toHaveStyle({ borderWidth: undefined });
  expect(screen.getByText('18', { includeHiddenElements: true })).toHaveStyle({
    color: navy.progress.calendarText,
  });
  expect(today).toHaveStyle({ borderColor: navy.primary });
});
