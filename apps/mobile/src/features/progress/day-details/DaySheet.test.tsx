import { act, fireEvent, render } from '@testing-library/react-native';
import {
  Animated,
  Keyboard,
  StyleSheet,
  TextInput,
  type KeyboardEvent,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import * as calendar from '../calendar-dates';
import type { ProgressEntry } from '../types';
import { DaySheet } from './DaySheet';

let mockReduceMotion = true;
jest.mock('../../../platform/motion/motion', () => ({
  useReduceMotion: () => mockReduceMotion,
}));
beforeEach(() => {
  mockReduceMotion = true;
});
jest.mock('./entries/useEntryMotion', () =>
  jest.requireActual('./entries/useEntryMotion.ts'),
);

// Anthony removed the X. The backdrop tap, VoiceOver's activate action on the
// backdrop and the escape gesture still close, each through the dirty-close
// guard.
it.each(['tap', 'activate', 'escape'] as const)(
  'has no close button and closes on a backdrop %s through the dirty-close guard',
  async (gesture) => {
    const onClose = jest.fn();
    const beforeClose = jest.fn<void, [() => void]>();
    const screen = await render(
      <DaySheet
        date="2026-10-10"
        loading={false}
        error={false}
        loadMoreError={false}
        hasMore={false}
        loadingMore={false}
        fetching={false}
        onClose={onClose}
        beforeClose={beforeClose}
      />,
    );
    expect(
      screen.queryByTestId('day-sheet-close', { includeHiddenElements: true }),
    ).toBeNull();
    const closers = screen.getAllByRole('button', {
      name: 'Close day details',
    });
    expect(closers).toHaveLength(1);
    const backdrop = closers[0]!;
    expect(backdrop.props.testID).toBe('day-sheet-backdrop');
    expect(backdrop.props.accessibilityActions).toEqual([{ name: 'activate' }]);
    if (gesture === 'tap') await fireEvent.press(backdrop);
    else if (gesture === 'activate')
      await fireEvent(backdrop, 'accessibilityAction', {
        nativeEvent: { actionName: 'activate' },
      });
    else
      await fireEvent(
        screen.container.queryAll(
          (node) => node.props.accessibilityViewIsModal === true,
        )[0]!,
        'accessibilityEscape',
      );
    expect(beforeClose).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    await act(() => beforeClose.mock.calls[0]![0]());
    expect(onClose).toHaveBeenCalledTimes(1);
  },
);

it('expands above the keyboard while keeping the header below the top safe area', async () => {
  const listeners: ((event: KeyboardEvent) => void)[] = [];
  const listen = Keyboard.addListener.bind(Keyboard);
  const spy = jest
    .spyOn(Keyboard, 'addListener')
    .mockImplementation((event, callback) => {
      if (event === 'keyboardWillShow') listeners.push(callback);
      return listen(event, callback);
    });
  try {
    const screen = await render(
      <SafeAreaInsetsContext.Provider
        value={{ top: 59, bottom: 34, left: 0, right: 0 }}
      >
        <DaySheet
          date="2026-10-10"
          loading={false}
          error={false}
          loadMoreError={false}
          hasMore={false}
          loadingMore={false}
          fetching={false}
          onClose={() => {}}
          editingId="attempt-1"
        />
      </SafeAreaInsetsContext.Provider>,
    );
    await act(() => {
      for (const listener of listeners)
        listener({
          duration: 250,
          easing: 'keyboard',
          isEventFromThisApp: true,
          startCoordinates: {
            screenX: 0,
            screenY: 844,
            height: 344,
            width: 390,
          },
          endCoordinates: { screenX: 0, screenY: 500, height: 344, width: 390 },
        });
    });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('day-sheet-keyboard-viewport').props.style,
      ).paddingTop,
    ).toBe(59);
    expect(
      StyleSheet.flatten(screen.getByTestId('day-sheet-panel').props.style),
    ).toMatchObject({ maxHeight: '100%', minHeight: 0 });
    await screen.unmount();
  } finally {
    spy.mockRestore();
  }
});

it('bounds initial mounting for 41 attempts and updates only the selected row with current callbacks', async () => {
  const entries: ProgressEntry[] = Array.from({ length: 41 }, (_, index) => ({
    attemptId: `attempt-${index}`,
    instruction: `Synthetic challenge ${index}`,
    venue: 'streets',
    startedAt: '2026-10-10T16:00:00Z',
    timeZone: 'America/Toronto',
    reflectionStatus: 'none',
    feeling: null,
    reflectionText: null,
  }));
  const props = {
    date: '2026-10-10',
    day: { date: '2026-10-10', totalReps: 41, entries },
    loading: false,
    error: false,
    loadMoreError: false,
    hasMore: false,
    loadingMore: false,
    fetching: false,
    onClose: jest.fn(),
    onEditReflection: jest.fn(),
  };
  const format = jest.spyOn(calendar, 'activityTime');
  try {
    const screen = await render(<DaySheet {...props} />);
    expect(screen.getByText('41 reps')).toBeTruthy();
    // The total remains available while the list mounts only its first batch.
    expect(screen.queryByRole('button', { name: /Rep 41\./ })).toBeNull();
    expect(screen.getAllByRole('button', { name: /Rep \d+\./ })).toHaveLength(
      8,
    );
    expect(
      screen.queryByTestId('entry-details-content', {
        includeHiddenElements: true,
      }),
    ).toBeNull();
    format.mockClear();
    const latestEdit = jest.fn();
    await screen.rerender(
      <DaySheet
        {...props}
        day={{ ...props.day, entries: entries.map((entry) => ({ ...entry })) }}
        onEditReflection={latestEdit}
      />,
    );
    expect(format).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: /Rep 1\./ }));
    expect(latestEdit).toHaveBeenCalledWith('attempt-0');
    expect(props.onEditReflection).not.toHaveBeenCalled();
    const latestClose = jest.fn((work: () => void) => work());
    await screen.rerender(
      <DaySheet
        {...props}
        editingId="attempt-0"
        editor={<TextInput accessibilityLabel="Synthetic editor" />}
        beforeClose={latestClose}
      />,
    );
    expect(
      format.mock.calls.every(([instant]) => instant === entries[0]!.startedAt),
    ).toBe(true);
    // The selected row renders for the selection and the editor handoff. Each
    // other mounted row renders once more, only to hide its venue badge as
    // boards D2E and D2EC draw.
    expect(format).toHaveBeenCalledTimes(2 + 7);
    expect(
      screen.queryAllByTestId('entry-details-content', {
        includeHiddenElements: true,
      }),
    ).toHaveLength(1);
    await fireEvent.press(
      screen.getByRole('button', { name: /Rep 1.*Cancel/ }),
    );
    expect(latestClose).toHaveBeenCalledTimes(1);
    const input = screen.getByLabelText('Synthetic editor');
    const nearEnd = {
      nativeEvent: {
        contentOffset: { y: 100 },
        contentSize: { height: 700 },
        layoutMeasurement: { height: 500 },
      },
    };
    for (let page = 0; page < 5; page++)
      await fireEvent.scroll(
        screen.getByTestId('day-sheet-entry-list'),
        nearEnd,
      );
    expect(screen.getByRole('button', { name: /Rep 41\./ })).toBeTruthy();
    expect(screen.getByLabelText('Synthetic editor')).toBe(input);
    await screen.rerender(<DaySheet {...props} date={null} day={undefined} />);
    await screen.rerender(<DaySheet {...props} />);
    expect(screen.getAllByRole('button', { name: /Rep \d+\./ })).toHaveLength(
      8,
    );
    await screen.unmount();
  } finally {
    format.mockRestore();
  }
});

it.each([400, 900])(
  'centers the offline message below the header within a %s-point screen',
  async (height) => {
    const dimensions = jest
      .spyOn(
        require('react-native') as typeof import('react-native'),
        'useWindowDimensions',
      )
      .mockReturnValue({ width: 390, height, scale: 3, fontScale: 1 });
    const onClose = jest.fn();
    try {
      const screen = await render(
        <DaySheet
          date="2026-09-17"
          loading={false}
          error={false}
          loadMoreError={false}
          hasMore={false}
          loadingMore={false}
          fetching={false}
          connectionRequired
          onClose={onClose}
        />,
      );
      expect(screen.getByRole('alert')).toHaveTextContent(
        "You're currently offline",
      );
      expect(
        screen.getByText(
          'Connect to the internet to view this day’s activity.',
        ),
      ).toBeTruthy();
      expect(screen.queryByTestId('day-sheet-entry-list')).toBeNull();
      expect(
        screen.queryByRole('button', { name: 'Try loading attempts again' }),
      ).toBeNull();
      expect(screen.getByTestId('day-sheet-size')).toHaveStyle({
        height: Math.min(470, (height * 2) / 3, height - 12),
      });
      expect(
        StyleSheet.flatten(
          screen.container.queryAll((node) => node.type === 'RCTScrollView')[0]!
            .props.contentContainerStyle,
        ),
      ).toMatchObject({
        flexGrow: 1,
        justifyContent: 'center',
        alignItems: 'center',
      });
      expect(
        screen.getByTestId('day-initial-error-illustration', {
          includeHiddenElements: true,
        }).props['aria-hidden'],
      ).toBe(true);
      await fireEvent.press(
        screen.getAllByRole('button', { name: 'Close day details' })[0]!,
      );
      expect(onClose).toHaveBeenCalledTimes(1);
      await screen.unmount();
    } finally {
      dimensions.mockRestore();
    }
  },
);

it('opens and closes immediately with reduced motion, including repeated show/layout events', async () => {
  const timing = jest.spyOn(Animated, 'timing');
  const onClose = jest.fn();
  try {
    const screen = await render(
      <DaySheet
        date="2026-09-18"
        loading={false}
        error={false}
        loadMoreError={false}
        hasMore={false}
        loadingMore={false}
        fetching={false}
        onClose={onClose}
      />,
    );
    await fireEvent(
      screen.container.queryAll((node) => node.type === 'Modal')[0]!,
      'show',
    );
    await fireEvent(screen.getByTestId('day-sheet-panel'), 'layout', {
      nativeEvent: { layout: { width: 390, height: 360 } },
    });
    expect(timing).not.toHaveBeenCalled();
    expect(
      StyleSheet.flatten(screen.getByTestId('day-sheet-panel').props.style)
        .transform,
    ).toEqual([{ translateY: 0 }]);
    await fireEvent.press(screen.getByTestId('day-sheet-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(timing).not.toHaveBeenCalled();
  } finally {
    timing.mockRestore();
  }
});

it.each(['opening', 'closing'])(
  'settles an in-flight %s when reduced motion becomes enabled',
  async (stage) => {
    mockReduceMotion = false;
    const onClose = jest.fn();
    const props = {
      date: '2026-09-18',
      loading: false,
      error: false,
      loadMoreError: false,
      hasMore: false,
      loadingMore: false,
      fetching: false,
      onClose,
    };
    const timing = jest.spyOn(Animated, 'timing').mockReturnValue({
      start: jest.fn(),
      stop: jest.fn(),
      reset: jest.fn(),
    });
    try {
      const screen = await render(<DaySheet {...props} />);
      await fireEvent(
        screen.container.queryAll((node) => node.type === 'Modal')[0]!,
        'show',
      );
      if (stage === 'closing')
        await fireEvent.press(screen.getByTestId('day-sheet-backdrop'));
      mockReduceMotion = true;
      await screen.rerender(<DaySheet {...props} />);
      expect(onClose).toHaveBeenCalledTimes(stage === 'closing' ? 1 : 0);
      if (stage === 'opening')
        expect(
          StyleSheet.flatten(screen.getByTestId('day-sheet-panel').props.style)
            .transform,
        ).toEqual([{ translateY: 0 }]);
      await screen.unmount();
    } finally {
      timing.mockRestore();
    }
  },
);

it('ignores an exit callback delivered after its sheet unmounts', async () => {
  mockReduceMotion = false;
  let finish!: (result: { finished: boolean }) => void;
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue({
    start: (callback) => {
      finish = callback!;
    },
    stop: jest.fn(),
    reset: jest.fn(),
  });
  const onClose = jest.fn();
  try {
    const screen = await render(
      <DaySheet
        date="2026-09-18"
        loading={false}
        error={false}
        loadMoreError={false}
        hasMore={false}
        loadingMore={false}
        fetching={false}
        onClose={onClose}
      />,
    );
    await fireEvent.press(screen.getByTestId('day-sheet-backdrop'));
    await screen.unmount();
    finish({ finished: true });
    expect(onClose).not.toHaveBeenCalled();
  } finally {
    timing.mockRestore();
  }
});

describe('venue badges while a rep is edited', () => {
  const entries: ProgressEntry[] = ['streets', 'cafe', 'park'].map(
    (venue, index) => ({
      attemptId: `attempt-${index}`,
      instruction: `Synthetic challenge ${index}`,
      venue: venue as ProgressEntry['venue'],
      startedAt: '2026-10-10T16:00:00Z',
      timeZone: 'America/Toronto',
      reflectionStatus: 'none',
      feeling: null,
      reflectionText: null,
    }),
  );
  const props = {
    date: '2026-10-10',
    day: { date: '2026-10-10', totalReps: 3, entries },
    loading: false,
    error: false,
    loadMoreError: false,
    hasMore: false,
    loadingMore: false,
    fetching: false,
    onClose: jest.fn(),
    onEditReflection: jest.fn(),
  };
  const badges = (screen: Awaited<ReturnType<typeof render>>) =>
    screen.queryAllByTestId('entry-venue', { includeHiddenElements: true });

  it('hides every badge in edit, as boards D2E and D2EC draw, and returns them at once with reduced motion', async () => {
    const screen = await render(<DaySheet {...props} />);
    expect(badges(screen)).toHaveLength(3);
    await screen.rerender(
      <DaySheet
        {...props}
        editingId="attempt-1"
        editor={<TextInput accessibilityLabel="Synthetic editor" />}
      />,
    );
    expect(badges(screen)).toHaveLength(0);
    // The accessible name still carries each rep's venue.
    expect(
      screen.getByRole('button', { name: /Rep 1\..*Venue: / }),
    ).toBeTruthy();
    await screen.rerender(<DaySheet {...props} />);
    expect(badges(screen)).toHaveLength(3);
    await screen.unmount();
  });

  it('keeps the badges hidden until the edited rep finishes collapsing', async () => {
    mockReduceMotion = false;
    const done: ((result: { finished: boolean }) => void)[] = [];
    const parallel = jest.spyOn(Animated, 'parallel').mockReturnValue({
      start: (callback?: (result: { finished: boolean }) => void) => {
        if (callback) done.push(callback);
      },
      stop: jest.fn(),
      reset: jest.fn(),
    });
    try {
      const screen = await render(
        <DaySheet
          {...props}
          editingId="attempt-1"
          editor={<TextInput accessibilityLabel="Synthetic editor" />}
        />,
      );
      await fireEvent(
        screen.getByTestId('entry-details-content', {
          includeHiddenElements: true,
        }),
        'layout',
        { nativeEvent: { layout: { height: 144 } } },
      );
      await act(() => done.shift()!({ finished: true }));
      expect(badges(screen)).toHaveLength(0);
      await screen.rerender(<DaySheet {...props} />);
      // The collapse has started and not finished.
      expect(done).toHaveLength(1);
      expect(badges(screen)).toHaveLength(0);
      await act(() => done.shift()!({ finished: true }));
      expect(badges(screen)).toHaveLength(3);
      await screen.unmount();
    } finally {
      parallel.mockRestore();
    }
  });

  it('returns the badges once a saved reflection settles in place with reduced motion', async () => {
    const screen = await render(<DaySheet {...props} />);
    await fireEvent.press(screen.getByRole('button', { name: /Rep 2\./ }));
    await screen.rerender(
      <DaySheet
        {...props}
        editingId="attempt-1"
        editor={<TextInput accessibilityLabel="Synthetic editor" />}
      />,
    );
    await fireEvent(screen.getByTestId('entry-details-content'), 'layout', {
      nativeEvent: { layout: { height: 144 } },
    });
    const saved = entries.map((entry, index) =>
      index === 1
        ? {
            ...entry,
            reflectionStatus: 'submitted' as const,
            reflectionText: 'Synthetic note',
          }
        : entry,
    );
    await screen.rerender(
      <DaySheet {...props} day={{ ...props.day, entries: saved }} />,
    );
    expect(screen.getByText('Synthetic note')).toBeTruthy();
    expect(badges(screen)).toHaveLength(0);
    await fireEvent(screen.getByTestId('entry-details-content'), 'layout', {
      nativeEvent: { layout: { height: 80 } },
    });
    expect(badges(screen)).toHaveLength(3);
    await screen.unmount();
  });

  it('stops hiding the badges when the rep leaving edit leaves the list', async () => {
    mockReduceMotion = false;
    const parallel = jest.spyOn(Animated, 'parallel').mockReturnValue({
      start: jest.fn(),
      stop: jest.fn(),
      reset: jest.fn(),
    });
    try {
      const screen = await render(
        <DaySheet
          {...props}
          editingId="attempt-1"
          editor={<TextInput accessibilityLabel="Synthetic editor" />}
        />,
      );
      await fireEvent(screen.getByTestId('entry-details-content'), 'layout', {
        nativeEvent: { layout: { height: 144 } },
      });
      await screen.rerender(<DaySheet {...props} />);
      expect(badges(screen)).toHaveLength(0);
      const remaining = [entries[0]!, entries[2]!];
      await screen.rerender(
        <DaySheet
          {...props}
          day={{ ...props.day, totalReps: 2, entries: remaining }}
        />,
      );
      expect(badges(screen)).toHaveLength(2);
      await screen.unmount();
    } finally {
      parallel.mockRestore();
    }
  });

  it('never leaves the badges hidden when the sheet moves to another day mid-collapse', async () => {
    mockReduceMotion = false;
    const parallel = jest.spyOn(Animated, 'parallel').mockReturnValue({
      start: jest.fn(),
      stop: jest.fn(),
      reset: jest.fn(),
    });
    try {
      const screen = await render(
        <DaySheet
          {...props}
          editingId="attempt-1"
          editor={<TextInput accessibilityLabel="Synthetic editor" />}
        />,
      );
      await screen.rerender(<DaySheet {...props} />);
      await screen.rerender(
        <DaySheet
          {...props}
          date="2026-10-11"
          day={{ ...props.day, date: '2026-10-11' }}
        />,
      );
      expect(badges(screen)).toHaveLength(3);
      await screen.unmount();
    } finally {
      parallel.mockRestore();
    }
  });
});
