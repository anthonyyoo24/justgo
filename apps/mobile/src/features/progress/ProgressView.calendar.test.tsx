import { fireEvent, render, within } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import type { ReactElement } from 'react';
import { AppearanceContext } from '../../platform/appearance/appearance';
import { themes, type Appearance } from '../../theme/palettes';
import { ProgressView } from './ProgressView';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../test-support/svg'),
);

jest.mock('expo-router', () => ({ Link: () => null }));
const mockFeedback = jest.fn();
jest.mock('../../platform/haptics/haptics', () => ({
  useHapticFeedback: () => mockFeedback,
}));
// Calendar cases read the drawn end state; StreakBand.test.tsx steps through
// the joined days' motion.
jest.mock('../../platform/motion/motion', () => ({
  useReduceMotion: () => true,
}));
jest.mock('./day-details/entries/useEntryMotion', () =>
  jest.requireActual('./day-details/entries/useEntryMotion.ts'),
);

import { month, callbacks } from '../../../test-support/progress/view';
import { stopPaint } from '../../theme/stop-paint';

const inTheme = (appearance: Appearance, ui: ReactElement) => (
  <AppearanceContext.Provider
    value={{
      ...themes[appearance],
      loading: false,
      saving: false,
      error: null,
      setAppearance: async () => {},
    }}
  >
    {ui}
  </AppearanceContext.Provider>
);

const monthBoard = {
  light: {
    arrowFill: '#FFFCF8',
    arrowBorder: '#E6D2C1',
    weekday: '#6A7B8C',
    idleDay: '#6A7B8C',
  },
  dark: {
    arrowFill: 'transparent',
    arrowBorder: 'rgba(249, 239, 232, 0.2)',
    weekday: 'rgba(249, 239, 232, 0.5)',
    idleDay: 'rgba(249, 239, 232, 0.55)',
  },
};

describe.each(['light', 'dark'] as const)('in the %s theme', (appearance) => {
  const theme = themes[appearance].colors;

  it.each(['loaded', 'loading', 'error'])(
    'uses the theme background while %s',
    async (state) => {
      const screen = await render(
        inTheme(
          appearance,
          <ProgressView
            month="2026-09"
            data={state === 'loaded' ? month : undefined}
            loading={state === 'loading'}
            error={state === 'error'}
            selectedDate={null}
            {...callbacks()}
          />,
        ),
      );
      expect(screen.getByTestId('progress-screen')).toHaveStyle({
        backgroundColor: theme.background,
      });
      expect(
        screen.getByTestId('screen-ground', {
          includeHiddenElements: true,
        }).props['aria-hidden'],
      ).toBe(true);
    },
  );

  it('draws active days inside their band, idle days plain, future days faint and today in the primary color', async () => {
    const screen = await render(
      inTheme(
        appearance,
        <ProgressView
          month="2026-09"
          data={month}
          selectedDate={null}
          {...callbacks()}
        />,
      ),
    );
    const day = (label: string) =>
      StyleSheet.flatten(screen.getByLabelText(label).props.style);
    const number = (label: string) =>
      StyleSheet.flatten(
        screen
          .getByLabelText(label)
          .queryAll((node) => node.type === 'Text')[0]!.props.style,
      ).color;

    // Board P1B-S6 rings the run, not each day inside it.
    expect(day('Friday, September 18, 2 reps').borderWidth).toBeUndefined();
    expect(day('Friday, September 18, 2 reps').backgroundColor).toBeUndefined();
    expect(
      StyleSheet.flatten(
        screen.getByTestId('streak-band-pill-2026-09-18', {
          includeHiddenElements: true,
        }).props.style,
      ),
    ).toMatchObject({
      borderWidth: 2,
      borderColor: theme.ring,
      backgroundColor: theme.chip,
      borderRadius: 19,
    });
    // Anthony: an active day's number is white in navy, ink in cream.
    expect(number('Friday, September 18, 2 reps')).toBe(
      appearance === 'dark' ? '#FFFFFF' : theme.text,
    );
    expect(
      StyleSheet.flatten(screen.getByText('September 2026').props.style).color,
    ).toBe(appearance === 'dark' ? '#FFFFFF' : theme.text);
    expect(day('Wednesday, September 2, 0 reps').borderWidth).toBeUndefined();
    expect(number('Wednesday, September 2, 0 reps')).toBe(
      monthBoard[appearance].idleDay,
    );
    expect(number('Monday, September 28, 0 reps')).toBe(theme.faintText);
    expect(day('Sunday, September 27, today, 0 reps')).toMatchObject({
      borderWidth: 3,
      borderColor: theme.primary,
      backgroundColor: theme.chip,
    });
    // Today is ringed too and keeps the active days' number color.
    expect(number('Sunday, September 27, today, 0 reps')).toBe(
      theme.progress.calendarText,
    );
    expect(
      StyleSheet.flatten(
        screen.getByTestId('rep-badge-2026-09-18').props.style,
      ),
    ).toMatchObject({
      backgroundColor: theme.primary,
      boxShadow: `0 0 0 2px ${theme.background}`,
    });
  });

  it('draws the month arrows, weekday letters and idle days as board P1 or P1C does', async () => {
    const screen = await render(
      inTheme(
        appearance,
        <ProgressView
          month="2026-09"
          data={month}
          selectedDate={null}
          {...callbacks()}
        />,
      ),
    );
    const board = monthBoard[appearance];
    for (const name of ['Previous month', 'Next month']) {
      const circle = screen
        .getByRole('button', { name })
        .queryAll((node) => node.type === 'View')[0]!;
      expect(StyleSheet.flatten(circle.props.style)).toMatchObject({
        width: 34,
        borderWidth: 1.5,
        borderColor: board.arrowBorder,
        backgroundColor: board.arrowFill,
      });
    }
    expect(screen.getByText('M')).toHaveStyle({ color: board.weekday });
  });

  it('shows the current streak large in the text color with its label in the progress streak color', async () => {
    const screen = await render(
      inTheme(
        appearance,
        <ProgressView
          month="2026-09"
          data={{ ...month, currentStreak: 8, bestStreak: 12 }}
          selectedDate={null}
          {...callbacks()}
        />,
      ),
    );
    const streak = screen.getByTestId('progress-value-streak');
    expect(streak).toHaveTextContent('8');
    expect(streak).toHaveStyle({ color: theme.text, fontSize: 58 });
    expect(screen.getByText('Current streak')).toHaveStyle({
      color: theme.progress.streakLabel,
      textTransform: 'uppercase',
    });
    expect(screen.getByText('Best streak')).toHaveStyle({
      color: theme.progress.metricLabel,
    });
    expect(screen.getByTestId('progress-month-summary')).toHaveStyle({
      backgroundColor: theme.panel,
      borderColor: theme.progress.summaryBorder,
    });
  });
});

it.each([
  [
    'light',
    {
      streakLabel: '#102C49',
      metricLabel: '#4A5E72',
      divider: '#E0D2C5',
      summaryNumber: '#102C49',
      summaryText: '#4A5E72',
      summaryBorder: '#E6D2C1',
      summaryShadow: '0 10px 24px rgba(110, 70, 40, 0.08)',
      legendRule: 'rgba(16, 44, 73, 0.16)',
      hint: '#4A5E72',
      todayGlow:
        '0 0 6px 1px rgba(233, 140, 106, 0.6), 0 0 18px 5px rgba(244, 164, 108, 0.38)',
      todayFill: ['#FFFCF8', '#FFF3E8', '#FCE1CB'],
    },
  ],
  [
    'dark',
    {
      streakLabel: '#FCE1CB',
      metricLabel: 'rgba(249, 239, 232, 0.6)',
      divider: 'rgba(249, 239, 232, 0.16)',
      summaryNumber: '#FCE1CB',
      summaryText: 'rgba(249, 239, 232, 0.62)',
      summaryBorder: 'rgba(249, 239, 232, 0.12)',
      summaryShadow: undefined,
      legendRule: 'rgba(249, 239, 232, 0.18)',
      hint: 'rgba(249, 239, 232, 0.55)',
      todayGlow: '0 0 12px 1px rgba(252, 225, 203, 0.42)',
      todayFill: null,
    },
  ],
] as const)(
  'paints the %s Progress card, month summary and today the way boards P1C and P1 do',
  async (appearance, board) => {
    const screen = await render(
      inTheme(
        appearance,
        <ProgressView
          month="2026-09"
          data={{ ...month, currentStreak: 3 }}
          selectedDate={null}
          {...callbacks()}
        />,
      ),
    );
    const style = (node: { props: { style?: unknown } }) =>
      StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;
    expect(screen.getByText('Current streak')).toHaveStyle({
      color: board.streakLabel,
    });
    expect(screen.getByText('Best streak')).toHaveStyle({
      color: board.metricLabel,
    });
    expect(screen.getByText('Total reps')).toHaveStyle({
      color: board.metricLabel,
    });
    const stats = screen.getByTestId('progress-stats');
    const divider = stats.queryAll(
      (node) => style(node).width === 1 && style(node).height === 34,
    )[0]!;
    expect(style(divider).backgroundColor).toBe(board.divider);
    const summary = screen.getByTestId('progress-month-summary');
    expect(style(summary)).toMatchObject({ borderColor: board.summaryBorder });
    expect(style(summary).boxShadow).toBe(board.summaryShadow);
    expect(within(summary).getByText(String(month.monthlyReps))).toHaveStyle({
      color: board.summaryNumber,
    });
    expect(within(summary).getByText(/active day/)).toHaveStyle({
      color: board.summaryText,
    });
    expect(within(summary).getByText(/Small numbers/)).toHaveStyle({
      color: board.summaryText,
    });
    const legend = within(summary).getByText('#').parent!.parent!;
    expect(style(legend).borderLeftColor).toBe(board.legendRule);
    expect(screen.getByText(/Tap an active day/)).toHaveStyle({
      color: board.hint,
    });
    const today = screen.getByLabelText('Sunday, September 27, today, 0 reps');
    expect(style(today).boxShadow).toBe(board.todayGlow);
    const fill = screen.queryByTestId('calendar-today-fill', {
      includeHiddenElements: true,
    });
    if (board.todayFill === null) {
      expect(fill).toBeNull();
      return;
    }
    expect(
      fill!
        .queryAll((node) => node.type === 'Stop')
        .map((stop) => ({
          stopColor: stop.props.stopColor,
          stopOpacity: stop.props.stopOpacity,
        })),
    ).toEqual(board.todayFill.map((color) => stopPaint(color)));
  },
);

it.each([0, 1, 2])(
  'uses singular and plural Progress copy for %s',
  async (days) => {
    const screen = await render(
      <ProgressView
        month="2026-09"
        data={{
          ...month,
          currentStreak: days,
          bestStreak: days,
          monthlyReps: days,
        }}
        selectedDate={null}
        {...callbacks()}
      />,
    );
    const unit = days === 1 ? 'day' : 'days';
    expect(screen.getByTestId('progress-value-streak')).toHaveTextContent(
      new RegExp(`^${days}$`),
    );
    expect(screen.getByLabelText(`${days} ${unit}`)).toBe(
      screen.getByTestId('progress-value-streak'),
    );
    expect(screen.getByTestId('progress-value-best')).toHaveTextContent(
      new RegExp(`^${days}\\s${unit}$`),
    );
    expect(
      screen.getByText(`${days === 1 ? 'rep' : 'reps'} this month`),
    ).toBeTruthy();
  },
);

it('keeps loading inside the calendar and numeric slots, then enables loaded days', async () => {
  const actions = callbacks();
  const screen = await render(
    <ProgressView month="2026-09" loading selectedDate={null} {...actions} />,
  );
  expect(
    screen.getByLabelText('Loading progress').props.accessibilityState.busy,
  ).toBe(true);
  expect(
    screen.getAllByTestId('progress-calendar-skeleton', {
      includeHiddenElements: true,
    }),
  ).toHaveLength(35);
  const skeletonShape = StyleSheet.flatten(
    screen.getAllByTestId('progress-calendar-skeleton', {
      includeHiddenElements: true,
    })[0]!.props.style,
  );
  for (const id of ['streak', 'best', 'reps'])
    expect(
      screen.getByTestId(`progress-metric-skeleton-${id}`, {
        includeHiddenElements: true,
      }),
    ).toBeTruthy();
  expect(
    screen.getByTestId('progress-month-reps-skeleton', {
      includeHiddenElements: true,
    }),
  ).toBeTruthy();
  expect(
    screen.getByTestId('progress-active-days-skeleton', {
      includeHiddenElements: true,
    }),
  ).toBeTruthy();
  expect(
    screen.getByText('Tap an active day to see your Openers'),
  ).toBeTruthy();
  expect(screen.queryByText('Loading your progress…')).toBeNull();
  expect(screen.queryByText('We couldn’t load your progress.')).toBeNull();
  expect(screen.queryByText('0')).toBeNull();
  expect(screen.queryAllByRole('progressbar')).toHaveLength(0);
  expect(screen.queryByRole('button', { name: /September 18/ })).toBeNull();

  await screen.rerender(
    <ProgressView
      month="2026-09"
      data={month}
      selectedDate={null}
      {...actions}
    />,
  );
  expect(screen.queryByLabelText('Loading progress')).toBeNull();
  expect(
    screen.queryAllByTestId('progress-calendar-skeleton', {
      includeHiddenElements: true,
    }),
  ).toHaveLength(0);
  const dayShape = StyleSheet.flatten(
    screen.getByRole('button', { name: 'Friday, September 18, 2 reps' }).props
      .style,
  );
  expect(skeletonShape.width).toBe(dayShape.width);
  expect(skeletonShape.height).toBe(dayShape.height);
  expect(skeletonShape.borderRadius).toBe(dayShape.borderRadius);
  expect(skeletonShape.borderRadius).toBeGreaterThanOrEqual(
    skeletonShape.width / 2,
  );
  mockFeedback.mockClear();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Friday, September 18, 2 reps' }),
  );
  expect(actions.onOpenDay).toHaveBeenCalledWith('2026-09-18');
  expect(mockFeedback.mock.calls).toEqual([['selection']]);
});

it('preserves available progress during a refresh and stops skeletons on a failure', async () => {
  const props = { month: '2026-09', selectedDate: null, ...callbacks() };
  const screen = await render(<ProgressView {...props} data={month} loading />);
  expect(screen.queryByLabelText('Loading progress')).toBeNull();
  expect(
    screen.getByRole('button', { name: 'Friday, September 18, 2 reps' }),
  ).toBeTruthy();
  await screen.rerender(<ProgressView {...props} loading error />);
  expect(screen.getByText('We couldn’t load your progress.')).toBeTruthy();
  expect(
    screen.queryAllByTestId('progress-calendar-skeleton', {
      includeHiddenElements: true,
    }),
  ).toHaveLength(0);
});

it('explains paused aggregate reads without shimmer or a misleading error and retry', async () => {
  const screen = await render(
    <ProgressView
      month="2026-09"
      selectedDate={null}
      data={{ ...month, monthlyReps: null, activeDays: null, days: undefined }}
      loading
      summaryLoading
      error
      summaryError
      waitingForSync
      {...callbacks()}
    />,
  );
  expect(screen.getByText('Syncing your latest activity…')).toBeTruthy();
  expect(
    screen.getByTestId('progress-calendar-card').props.accessibilityState.busy,
  ).toBe(false);
  expect(screen.queryByLabelText('Loading progress')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByText('No completed Openers this month yet.')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Retry progress' })).toBeNull();
  expect(
    screen.queryAllByTestId('progress-calendar-skeleton', {
      includeHiddenElements: true,
    }),
  ).toHaveLength(0);
  expect(
    screen.queryAllByTestId('progress-metric-skeleton-reps', {
      includeHiddenElements: true,
    }),
  ).toHaveLength(0);
});

it('keeps a loaded calendar usable while an uncached summary waits for sync', async () => {
  const screen = await render(
    <ProgressView
      month="2026-09"
      selectedDate={null}
      data={{
        ...month,
        totalReps: null,
        currentStreak: null,
        bestStreak: null,
      }}
      waitingForSync
      {...callbacks()}
    />,
  );
  expect(screen.getByText('Syncing your latest activity…')).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Friday, September 18, 2 reps' }),
  ).toBeEnabled();
  expect(screen.queryByRole('button', { name: 'Retry progress' })).toBeNull();
});

it('reads the streak label before its number and keeps the metric labels', async () => {
  const screen = await render(
    <ProgressView
      month="2026-09"
      data={month}
      selectedDate={null}
      {...callbacks()}
    />,
  );
  const texts = screen
    .getByTestId('progress-calendar-card')
    .queryAll((node) => node.type === 'Text')
    .map((node) => node.props.testID ?? node.props.children);
  expect(texts.indexOf('Current streak')).toBeGreaterThanOrEqual(0);
  expect(texts.indexOf('Current streak')).toBeLessThan(
    texts.indexOf('progress-value-streak'),
  );
  expect(screen.getByText('Best streak')).toBeTruthy();
  expect(screen.getByText('Total reps')).toBeTruthy();
  expect(screen.getByTestId('progress-value-reps')).toHaveTextContent('2');
  expect(
    screen.getByTestId('progress-metric-icon-streak', {
      includeHiddenElements: true,
    }).props['aria-hidden'],
  ).toBe(true);
  expect(screen.queryByText('DAY STREAK')).toBeNull();
});

it('keeps today without reps unselectable and without a badge', async () => {
  const actions = callbacks();
  const screen = await render(
    <ProgressView
      month="2026-09"
      data={{ ...month, today: '2026-09-30' }}
      selectedDate={null}
      {...actions}
    />,
  );
  const today = screen.getByLabelText('Wednesday, September 30, today, 0 reps');
  expect(today.props.accessibilityState.disabled).toBe(true);
  expect(screen.queryByTestId('rep-badge-2026-09-30')).toBeNull();
  await fireEvent.press(today);
  expect(actions.onOpenDay).not.toHaveBeenCalled();
});

it('keeps today with reps tappable and its badge inside the cell', async () => {
  const actions = callbacks();
  const screen = await render(
    <ProgressView
      month="2026-09"
      data={{
        ...month,
        totalReps: 10,
        monthlyReps: 10,
        days: [{ date: '2026-09-27', reps: 10 }],
      }}
      selectedDate={null}
      {...actions}
    />,
  );
  const today = screen.getByRole('button', {
    name: 'Sunday, September 27, today, 10 reps',
  });
  const cell = StyleSheet.flatten(
    screen.getByTestId('calendar-cell-2026-09-27').props.style,
  );
  const circle = StyleSheet.flatten(today.props.style);
  const badge = StyleSheet.flatten(
    screen.getByTestId('rep-badge-2026-09-27').props.style,
  );
  // Board P1B-S6 sets today's badge 4pt outside its 3pt ring, like every other
  // day's badge, so it pokes out of the circle but stays in the 50-point cell.
  expect(circle.borderWidth + badge.top).toBe(-4);
  expect(circle.borderWidth + badge.right).toBe(-4);
  expect(
    (cell.height - circle.height) / 2 + circle.borderWidth + badge.top,
  ).toBeGreaterThanOrEqual(0);
  expect(badge.minWidth).toBe(badge.height);
  await fireEvent.press(today);
  expect(actions.onOpenDay).toHaveBeenCalledWith('2026-09-27');
});

it('shows a larger # in the legend than the calendar rep badges', async () => {
  const screen = await render(
    <ProgressView
      month="2026-09"
      data={month}
      selectedDate={null}
      {...callbacks()}
    />,
  );
  const legendSize = StyleSheet.flatten(
    screen.getByText('#').props.style,
  ).fontSize;
  const calendarBadge = screen.getByTestId('rep-badge-2026-09-18');
  const calendarSize = StyleSheet.flatten(
    calendarBadge.queryAll((node) => node.type === 'Text')[0]!.props.style,
  ).fontSize;
  expect(legendSize).toBeGreaterThan(calendarSize);
});

it('keeps the calendar visible without presenting a failed request as zero activity', async () => {
  const actions = callbacks();
  const retry = jest.fn();
  const screen = await render(
    <ProgressView
      month="2026-09"
      selectedDate={null}
      error
      onRetryMonth={retry}
      {...actions}
    />,
  );
  expect(screen.getByText('We couldn’t load your progress.')).toBeTruthy();
  expect(screen.getByRole('header', { name: 'September 2026' })).toBeTruthy();
  expect(screen.getAllByText('—')).toHaveLength(4);
  expect(screen.getByText('reps this month')).toBeTruthy();
  expect(
    screen.getByLabelText('Friday, September 18, activity unavailable').props
      .accessibilityState.disabled,
  ).toBe(true);
  expect(screen.queryByText('0')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry progress' }));
  expect(retry).toHaveBeenCalledTimes(1);
});

it('shows real zero totals, a complete calendar, and a first Opener hint for a new account', async () => {
  const actions = callbacks();
  const screen = await render(
    <ProgressView
      month="2026-09"
      data={{
        ...month,
        totalReps: 0,
        monthlyReps: 0,
        activeDays: 0,
        days: [],
      }}
      selectedDate={null}
      {...actions}
    />,
  );
  expect(screen.getByTestId('progress-value-streak')).toHaveTextContent('0');
  expect(screen.getByTestId('progress-value-best')).toHaveTextContent(
    /^0\sdays$/,
  );
  expect(screen.getByTestId('progress-value-reps')).toHaveTextContent('0');
  expect(screen.getByText('on 0 active days')).toBeTruthy();
  expect(
    screen.getByText('Your first completed Opener will appear here.'),
  ).toBeTruthy();
  expect(
    screen.getByLabelText('Sunday, September 27, today, 0 reps'),
  ).toBeTruthy();
  expect(screen.queryByText('We couldn’t load your progress.')).toBeNull();
  expect(screen.queryByText('—')).toBeNull();
});

it('explains an empty month when the account has earlier activity', async () => {
  const actions = callbacks();
  const screen = await render(
    <ProgressView
      month="2026-08"
      data={{
        ...month,
        month: '2026-08',
        monthlyReps: 0,
        activeDays: 0,
        days: [],
      }}
      selectedDate={null}
      {...actions}
    />,
  );
  expect(screen.getByText('No completed Openers this month yet.')).toBeTruthy();
  expect(
    within(screen.getByTestId('progress-month-summary')).getByText('0'),
  ).toBeTruthy();
});

it('spaces the streak, stats, month, weekdays, grid and summary as board P1B-S6FNT does', async () => {
  const screen = await render(
    <ProgressView
      month="2026-11"
      data={{
        ...month,
        month: '2026-11',
        days: [{ date: '2026-11-02', reps: 1 }],
      }}
      selectedDate={null}
      {...callbacks()}
    />,
  );
  const style = (testID: string) =>
    StyleSheet.flatten(screen.getByTestId(testID).props.style);
  const textStyle = (text: string) =>
    StyleSheet.flatten(screen.getByText(text).props.style);
  const streak = style('progress-streak');
  const value = style('progress-value-streak');
  const label = textStyle('Current streak');
  const stats = style('progress-stats');
  const metricValue = style('progress-value-best');
  const metricLabel = textStyle('Best streak');
  const metric = style('progress-metric-best');
  const header = style('progress-month-header');
  const weekdays = style('progress-weekdays');
  const weekday = textStyle('M');
  const grid = style('progress-calendar-grid');
  const cell = style('calendar-cell-2026-11-02');
  const circle = StyleSheet.flatten(
    screen.getByRole('button', { name: /^Monday, November 2/ }).props.style,
  );
  const summary = style('progress-month-summary');
  const badge = style('rep-badge-2026-11-02');

  // Board P1B-S6FNT positions, measured from the safe area top (board y minus
  // the 50pt status bar). The board keeps no visible title row. Anthony asked
  // for the best streak and total reps numbers 4pt bigger than the board, with
  // their labels at the board's size, so from the stats down everything sits
  // lower: the value's center by 2 and the rest by 4.
  const grown = 4;
  const streakTop = streak.marginTop;
  expect(streakTop + value.lineHeight / 2).toBe(55);
  const labelTop = streakTop + value.lineHeight + label.marginTop;
  expect(labelTop).toBe(92);
  const statsTop = labelTop + label.lineHeight + stats.marginTop;
  expect(metricValue).toMatchObject({ fontSize: 26, lineHeight: 30 });
  expect(metricLabel).toMatchObject({ fontSize: 10.5, lineHeight: 11 });
  expect(statsTop + metricValue.lineHeight / 2).toBe(145 + 2);
  expect(statsTop + metricValue.lineHeight + metric.gap).toBe(162 + grown);
  const statsHeight =
    metricValue.lineHeight + metric.gap + metricLabel.lineHeight;
  const headerTop = statsTop + statsHeight + header.marginTop;
  expect(headerTop + header.minHeight / 2).toBe(227 + grown);
  const weekdaysTop = headerTop + header.minHeight + weekdays.marginTop;
  expect(weekdaysTop + weekday.lineHeight / 2).toBe(267.5 + grown);
  const gridTop = weekdaysTop + weekday.lineHeight + grid.marginTop;
  expect(gridTop + (cell.height - circle.height) / 2).toBe(286 + grown);
  // November 2026 spans five weeks.
  expect(gridTop + 5 * cell.height + summary.marginTop).toBe(552 + grown);
  // Anthony: the month and year are 4pt bigger than the board's 20, and white
  // in navy.
  expect(textStyle('November 2026')).toMatchObject({ fontSize: 24 });
  expect(badge).toMatchObject({ top: -4, right: -4 });

  // The board draws a 68pt flame in a 40 by 58 box, 8pt past its right edge,
  // and pulls the number 4pt back toward it.
  const flame = screen.getByTestId('progress-metric-icon-streak', {
    includeHiddenElements: true,
  });
  expect(flame.props).toMatchObject({ width: 68, height: 68 });
  expect(StyleSheet.flatten(flame.props.style)).toMatchObject({
    flexShrink: 0,
    marginVertical: -5,
    marginRight: -8,
  });
  expect(style('progress-flame')).toMatchObject({
    width: 40,
    height: 58,
    justifyContent: 'flex-end',
  });
  expect(value.left).toBe(-4);

  // Board P1 draws the two 34pt month circles 8pt apart.
  const arrows = ['Previous month', 'Next month'].map((name) =>
    StyleSheet.flatten(screen.getByRole('button', { name }).props.style),
  );
  const [previous, next] = arrows as [ViewStyle, ViewStyle];
  const nextLeft = Number(next.marginLeft ?? 0);
  expect(Number(previous.width) + nextLeft - 34).toBe(8);
});

const boardNovember = {
  ...month,
  month: '2026-11',
  today: '2026-11-21',
  days: [2, 3, 5, 9, 10, 11, 16, 17, 18, 19, 20, 21].map((day) => ({
    date: `2026-11-${String(day).padStart(2, '0')}`,
    reps: 1,
  })),
};
const bandShape = (screen: Awaited<ReturnType<typeof render>>, start: string) =>
  StyleSheet.flatten(
    screen.getByTestId(`streak-band-${start}`, { includeHiddenElements: true })
      .props.style,
  );
const bandStarts = (screen: Awaited<ReturnType<typeof render>>) =>
  screen
    .queryAllByTestId(/^streak-band-\d/, { includeHiddenElements: true })
    .map((node) => String(node.props.testID).replace('streak-band-', ''));

it('joins consecutive active days into the pills board P1B-S6FNT draws, row by row', async () => {
  const screen = await render(
    <ProgressView
      month="2026-11"
      data={boardNovember}
      selectedDate={null}
      {...callbacks()}
    />,
  );
  expect(bandStarts(screen)).toEqual([
    '2026-11-02',
    '2026-11-05',
    '2026-11-09',
    '2026-11-16',
  ]);
  const column = 100 / 7;
  // Each band runs from its first day's center to its last day's center,
  // 6pt down its 50pt week row, and draws 19pt round ends past both centers.
  for (const [start, row, first, days] of [
    ['2026-11-02', 0, 1, 2],
    ['2026-11-05', 0, 4, 1],
    ['2026-11-09', 1, 1, 3],
    ['2026-11-16', 2, 1, 6],
  ] as const) {
    const shape = bandShape(screen, start);
    expect(shape.top).toBe(row * 50 + 6);
    expect(shape.height).toBe(38);
    expect(parseFloat(String(shape.left))).toBeCloseTo((first + 0.5) * column);
    expect(parseFloat(String(shape.width))).toBeCloseTo((days - 1) * column);
    expect(
      StyleSheet.flatten(
        screen.getByTestId(`streak-band-pill-${start}`, {
          includeHiddenElements: true,
        }).props.style,
      ),
    ).toMatchObject({ left: -19, right: -19 });
  }
  expect(
    screen.getByTestId('streak-band-2026-11-16', {
      includeHiddenElements: true,
    }).props['aria-hidden'],
  ).toBe(true);
  // Days keep their own names and buttons inside a band.
  expect(
    screen.getByRole('button', { name: 'Saturday, November 21, today, 1 rep' }),
  ).toBeEnabled();
  expect(
    screen.getByRole('button', { name: 'Tuesday, November 3, 1 rep' }),
  ).toBeEnabled();
  expect(
    screen.getByLabelText('Wednesday, November 4, 0 reps').props
      .accessibilityState.disabled,
  ).toBe(true);
});

it.each([
  ['with reps', [{ date: '2026-09-30', reps: 1 }], ['2026-09-28']],
  ['without reps', [], ['2026-09-28']],
] as const)(
  'joins today to the run before it only %s',
  async (label, todayDays, starts) => {
    const screen = await render(
      inTheme(
        'light',
        <ProgressView
          month="2026-09"
          data={{
            ...month,
            today: '2026-09-30',
            days: [
              { date: '2026-09-28', reps: 2 },
              { date: '2026-09-29', reps: 1 },
              ...todayDays,
            ],
          }}
          selectedDate={null}
          {...callbacks()}
        />,
      ),
    );
    expect(bandStarts(screen)).toEqual(starts);
    const days = label === 'with reps' ? 3 : 2;
    expect(
      parseFloat(String(bandShape(screen, '2026-09-28').width)),
    ).toBeCloseTo(((days - 1) * 100) / 7);
    const today = StyleSheet.flatten(
      screen.getByLabelText(/^Wednesday, September 30, today/).props.style,
    );
    // A joined today takes the band's fill; a lone today keeps its own chip.
    expect(today.backgroundColor).toBe(
      label === 'with reps' ? undefined : themes.light.colors.chip,
    );
  },
);

it('joins a day with only a saved journal entry like a day with reps', async () => {
  const screen = await render(
    <ProgressView
      month="2026-09"
      journalDates={['2026-09-17']}
      data={month}
      selectedDate={null}
      {...callbacks()}
    />,
  );
  expect(bandStarts(screen)).toEqual(['2026-09-17']);
  expect(parseFloat(String(bandShape(screen, '2026-09-17').width))).toBeCloseTo(
    100 / 7,
  );
});

it('draws no bands while the month loads or its activity is unavailable', async () => {
  const props = { month: '2026-09', selectedDate: null, ...callbacks() };
  const screen = await render(<ProgressView {...props} loading />);
  expect(bandStarts(screen)).toEqual([]);
  await screen.rerender(<ProgressView {...props} error />);
  expect(bandStarts(screen)).toEqual([]);
});

it('keeps the Progress heading for screen readers without drawing a title', async () => {
  const screen = await render(
    <ProgressView
      month="2026-09"
      data={month}
      selectedDate={null}
      {...callbacks()}
    />,
  );
  const heading = screen.getByRole('header', { name: 'Progress' });
  expect(StyleSheet.flatten(heading.parent!.props.style)).toMatchObject({
    position: 'absolute',
    width: 1,
    height: 1,
    overflow: 'hidden',
  });
  expect(screen.queryByText(/challenge/i)).toBeNull();
});

// The floating tab bar covers the bottom 94 points of the Progress tab.
it.each([
  { space: undefined, paddingBottom: 32 },
  { space: 94, paddingBottom: 32 + 94 },
])(
  'ends the calendar $paddingBottom above the bottom edge',
  async ({ space, paddingBottom }) => {
    const view = (
      <ProgressView
        month="2026-09"
        data={month}
        selectedDate={null}
        {...callbacks()}
      />
    );
    const screen = await render(
      inTheme(
        'dark',
        space === undefined ? (
          view
        ) : (
          <BottomTabBarHeightContext.Provider value={space}>
            {view}
          </BottomTabBarHeightContext.Provider>
        ),
      ),
    );
    expect(screen.getByTestId('progress-calendar-content')).toHaveStyle({
      paddingBottom,
    });
  },
);
