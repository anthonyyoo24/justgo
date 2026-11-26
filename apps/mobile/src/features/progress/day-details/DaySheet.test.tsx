import { act, fireEvent, render } from '@testing-library/react-native';
import {
  Animated,
  Dimensions,
  Keyboard,
  StyleSheet,
  TextInput,
  type KeyboardEvent,
} from 'react-native';
import {
  SafeAreaInsetsContext,
  type Metrics,
} from 'react-native-safe-area-context';
import * as calendar from '../calendar-dates';
import type { ProgressEntry } from '../types';
import { DaySheet } from './DaySheet';

let mockWindowMetrics: Metrics | null = null;
// A getter, so each test sets the window metrics. Object spread would read
// the value once.
jest.mock('react-native-safe-area-context', () =>
  Object.defineProperty(
    { ...jest.requireActual<object>('react-native-safe-area-context') },
    'initialWindowMetrics',
    { get: () => mockWindowMetrics },
  ),
);
let mockReduceMotion = true;
jest.mock('../../../platform/motion/motion', () => ({
  useReduceMotion: () => mockReduceMotion,
}));
beforeEach(() => {
  mockReduceMotion = true;
  mockWindowMetrics = null;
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
          day={{
            date: '2026-10-10',
            totalReps: 1,
            entries: [
              {
                attemptId: 'attempt-1',
                instruction: 'Synthetic challenge',
                venue: 'streets',
                startedAt: '2026-10-10T16:00:00Z',
                timeZone: 'America/Toronto',
                reflectionStatus: 'none',
                feeling: null,
                reflectionText: null,
              },
            ],
          }}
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
          endCoordinates: {
            screenX: 0,
            screenY: Dimensions.get('window').height - 344,
            height: 344,
            width: 390,
          },
        });
    });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('day-sheet-keyboard-viewport').props.style,
      ).paddingTop,
    ).toBe(59);
    const panel = StyleSheet.flatten(
      screen.getByTestId('day-sheet-panel').props.style,
    );
    expect(panel).toMatchObject({ maxHeight: '100%', minHeight: 0 });
    // The panel rides above the keyboard on a lift added to its own offset,
    // in place of a KeyboardAvoidingView whose padding animation another
    // commit could interrupt into a jump that uncovered the screen behind.
    expect(panel.transform).toEqual([{ translateY: -344 }]);
    // Lifted past the home indicator, a SafeAreaView's own bottom inset fell
    // to zero mid-motion and dropped the list 34 under the keyboard. The panel
    // keeps the root's bottom inset instead.
    expect(panel.paddingBottom).toBe(34);
    expect(screen.getByTestId('day-sheet-panel').props.edges).toBeUndefined();
    // The last entry gets room to scroll its actions clear of the keyboard.
    expect(
      screen.getByTestId('day-sheet-entry-list').props.contentInset.bottom,
    ).toBeGreaterThanOrEqual(16);
    // A skirt in the sheet's fill hangs below it, so no lift can show a gap.
    const skirt = StyleSheet.flatten(
      screen.getByTestId('day-sheet-skirt', { includeHiddenElements: true })
        .props.style,
    );
    expect(skirt).toMatchObject({ position: 'absolute', top: '100%' });
    expect(skirt.backgroundColor).toBe(panel.backgroundColor);
    await screen.unmount();
  } finally {
    spy.mockRestore();
  }
});

// Native tabs give each tab its own safe-area provider, whose bottom inset
// counts the tab bar. The sheet covers the tab bar, so it keeps the window's
// own inset. The tab's 83 left a 49-point band under the last entry.
it('pads the iOS sheet by the window inset, not the tab bar inset', async () => {
  mockWindowMetrics = {
    insets: { top: 59, bottom: 34, left: 0, right: 0 },
    frame: { x: 0, y: 0, width: 390, height: 844 },
  };
  const screen = await render(
    <SafeAreaInsetsContext.Provider
      value={{ top: 59, bottom: 83, left: 0, right: 0 }}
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
      />
    </SafeAreaInsetsContext.Provider>,
  );
  expect(
    StyleSheet.flatten(screen.getByTestId('day-sheet-panel').props.style)
      .paddingBottom,
  ).toBe(34);
  await screen.unmount();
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
    // Both the selection and editor handoff leave the other seven rows untouched.
    expect(format).toHaveBeenCalledTimes(2);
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

  it('keeps every venue badge while a rep is edited, as Anthony asked', async () => {
    const screen = await render(<DaySheet {...props} />);
    expect(badges(screen)).toHaveLength(3);
    await screen.rerender(
      <DaySheet
        {...props}
        editingId="attempt-1"
        editor={<TextInput accessibilityLabel="Synthetic editor" />}
      />,
    );
    expect(badges(screen)).toHaveLength(3);
    await screen.rerender(<DaySheet {...props} />);
    expect(badges(screen)).toHaveLength(3);
    await screen.unmount();
  });
});
