import { fireEvent, render, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { ReactElement } from 'react';
import { AppearanceContext } from '../../platform/appearance/appearance';
import { themes, type Appearance } from '../../theme/palettes';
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

import { month, callbacks } from '../../../test-support/progress/view';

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
        screen.getByTestId('progress-backdrop', {
          includeHiddenElements: true,
        }).props['aria-hidden'],
      ).toBe(true);
    },
  );

  it('draws active days as rings, idle days plain, future days faint and today in the primary color', async () => {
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

    expect(day('Friday, September 18, 2 reps')).toMatchObject({
      borderWidth: 2,
      borderColor: theme.ring,
      backgroundColor: theme.chip,
    });
    expect(number('Friday, September 18, 2 reps')).toBe(theme.text);
    expect(day('Wednesday, September 2, 0 reps').borderWidth).toBeUndefined();
    expect(number('Wednesday, September 2, 0 reps')).toBe(theme.mutedText);
    expect(number('Monday, September 28, 0 reps')).toBe(theme.faintText);
    expect(day('Sunday, September 27, today, 0 reps')).toMatchObject({
      borderWidth: 3,
      borderColor: theme.primary,
      backgroundColor: theme.chip,
    });
    expect(number('Sunday, September 27, today, 0 reps')).toBe(theme.text);
    expect(
      StyleSheet.flatten(
        screen.getByTestId('rep-badge-2026-09-18').props.style,
      ),
    ).toMatchObject({ backgroundColor: theme.primary });
  });

  it('shows the current streak large in the text color with its label in the primary color', async () => {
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
      color: theme.primary,
      textTransform: 'uppercase',
    });
    expect(screen.getByText('Best streak')).toHaveStyle({
      color: theme.mutedText,
    });
    expect(screen.getByTestId('progress-month-summary')).toHaveStyle({
      backgroundColor: theme.panel,
      borderColor: theme.panelBorder,
    });
  });
});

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
    screen.getByText('Tap an active day to see your challenges'),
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
  await fireEvent.press(
    screen.getByRole('button', { name: 'Friday, September 18, 2 reps' }),
  );
  expect(actions.onOpenDay).toHaveBeenCalledWith('2026-09-18');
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
  expect(
    screen.queryByText('No completed challenges this month yet.'),
  ).toBeNull();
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
  // The badge pokes out of the circle but stays in the 50-point cell.
  expect((cell.height - circle.height) / 2 + badge.top).toBeGreaterThanOrEqual(
    0,
  );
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

it('shows real zero totals, a complete calendar, and a first challenge hint for a new account', async () => {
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
    screen.getByText('Your first completed challenge will appear here.'),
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
  expect(
    screen.getByText('No completed challenges this month yet.'),
  ).toBeTruthy();
  expect(
    within(screen.getByTestId('progress-month-summary')).getByText('0'),
  ).toBeTruthy();
});
