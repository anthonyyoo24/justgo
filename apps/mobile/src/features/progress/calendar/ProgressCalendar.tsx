import { useId, useMemo } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import type { ProgressDisplay as ProgressResponse } from '../types';
import { useTheme } from '../../../platform/appearance/appearance';
import { useHapticFeedback } from '../../../platform/haptics/haptics';
import {
  themes,
  type Appearance,
  type ThemeColors,
} from '../../../theme/palettes';
import { colors as palette, fontFamilies, layout } from '../../../theme/tokens';
import { ProgressSkeleton, useProgressShimmer } from './ProgressSkeleton';
import { calendarCells, dayLabel, monthLabel } from '../calendar-dates';
import { stopPaint } from '../../../theme/stop-paint';
import { useFloatingTabBarSpace } from '../../../components/FloatingTabBar';
import { SettingsGearCorner } from '../../../components/SettingsGear';
import { DAY, StreakBand } from './StreakBand';
import { streakBands } from './streak-bands';
export type ProgressCalendarProps = {
  month: string;
  journalDates?: string[] | undefined;
  data?: ProgressResponse | undefined;
  loading?: boolean;
  updatingMonth?: boolean;
  error?: boolean;
  connectionRequired?: boolean;
  summaryLoading?: boolean;
  summaryError?: boolean;
  waitingForSync?: boolean;
  selectedDate: string | null;
  /** False while another tab covers the screen, so a run that changes there jumps to its new length. */
  focused?: boolean;
  onMonth: (offset: number) => void;
  onOpenDay: (date: string) => void;
  onRetryMonth?: (() => void) | undefined;
};
const weekdays = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const days = (count: number) => (count === 1 ? 'day' : 'days');
/**
 * Render independently available summary values and month activity counts.
 * Missing day data retains loading/offline/error presentation instead of becoming
 * an empty calendar; day and rep labels follow the displayed counts.
 */
export function ProgressCalendar({
  month,
  journalDates,
  data,
  loading = false,
  updatingMonth = false,
  error = false,
  connectionRequired = false,
  summaryLoading = !data && loading && !error,
  summaryError = false,
  waitingForSync = false,
  selectedDate,
  focused = true,
  onMonth,
  onOpenDay,
  onRetryMonth,
}: ProgressCalendarProps) {
  const { appearance, colors } = useTheme();
  const feedback = useHapticFeedback();
  const styles = stylesFor[appearance];
  const tabBarSpace = useFloatingTabBarSpace();
  const cells = useMemo(() => calendarCells(month), [month]);
  const calendarAvailable = data?.days !== undefined;
  const summaryIsLoading = summaryLoading && !waitingForSync;
  const skeletonLoading =
    !calendarAvailable &&
    loading &&
    !error &&
    !connectionRequired &&
    !waitingForSync;
  const shimmer = useProgressShimmer(skeletonLoading || summaryIsLoading);
  const counts = useMemo(
    () => new Map(data?.days?.map((item) => [item.date, item.reps]) ?? []),
    [data],
  );
  const streak = data?.currentStreak ?? null;
  const isActive = (date: string) =>
    (calendarAvailable && (counts.get(date) ?? 0) > 0) ||
    (journalDates?.includes(date) ?? false);
  const bands = skeletonLoading ? [] : streakBands(cells, isActive);

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View
        testID="progress-calendar-content"
        style={[styles.content, { paddingBottom: 32 + tabBarSpace }]}
      >
        <View style={styles.hiddenHeading}>
          <Text accessibilityRole="header">Progress</Text>
        </View>
        <View
          testID="progress-calendar-card"
          accessibilityLabel={
            skeletonLoading || summaryIsLoading ? 'Loading progress' : undefined
          }
          accessibilityState={{ busy: skeletonLoading || summaryIsLoading }}
        >
          <View testID="progress-streak" style={styles.streak}>
            <Text style={styles.streakLabel}>Current streak</Text>
            <View style={styles.streakValueRow}>
              <View testID="progress-flame" style={styles.flame}>
                <Flame />
              </View>
              {summaryIsLoading ? (
                <View>
                  <Text
                    aria-hidden
                    style={[styles.streakValue, styles.sizingText]}
                  >
                    0
                  </Text>
                  <ProgressSkeleton
                    testID="progress-metric-skeleton-streak"
                    animation={shimmer}
                    style={StyleSheet.absoluteFill}
                  />
                </View>
              ) : (
                <Text
                  testID="progress-value-streak"
                  accessibilityLabel={
                    streak === null ? undefined : `${streak} ${days(streak)}`
                  }
                  style={styles.streakValue}
                >
                  {streak ?? '—'}
                </Text>
              )}
            </View>
          </View>
          <View testID="progress-stats" style={styles.stats}>
            <Metric
              id="best"
              label="Best streak"
              value={data?.bestStreak ?? null}
              unit
              loading={summaryIsLoading}
              shimmer={shimmer}
              styles={styles}
            />
            <View aria-hidden style={styles.statsDivider} />
            <Metric
              id="reps"
              label="Total reps"
              value={data?.totalReps ?? null}
              loading={summaryIsLoading}
              shimmer={shimmer}
              styles={styles}
            />
          </View>
          <View testID="progress-month-header" style={styles.monthHeader}>
            <Text accessibilityRole="header" style={styles.monthTitle}>
              {monthLabel(month)}
            </Text>
            <View style={styles.monthButtons}>
              {updatingMonth && (
                <ActivityIndicator
                  accessibilityLabel="Loading month"
                  color={colors.text}
                  size="small"
                />
              )}
              <MonthButton
                label="Previous month"
                path="M15 5l-7 7 7 7"
                onPress={() => onMonth(-1)}
                styles={styles}
                color={colors.text}
              />
              <MonthButton
                label="Next month"
                path="M9 5l7 7-7 7"
                onPress={() => onMonth(1)}
                styles={styles}
                color={colors.text}
                trailing
              />
            </View>
          </View>
          {summaryError && !waitingForSync && (
            <Text accessibilityRole="alert" style={styles.warning}>
              Couldn’t refresh your summary.
            </Text>
          )}
          {((!calendarAvailable && !skeletonLoading) ||
            (waitingForSync && data?.totalReps == null)) && (
            <View style={styles.state}>
              {waitingForSync ? (
                <Text accessibilityLiveRegion="polite" style={styles.stateText}>
                  Syncing your latest activity…
                </Text>
              ) : (
                <>
                  <Text accessibilityRole="alert" style={styles.stateText}>
                    {connectionRequired
                      ? 'You’re offline. Saved journal entries are available; connect to refresh Opener counts.'
                      : 'We couldn’t load your progress.'}
                  </Text>
                  {!connectionRequired && (
                    <Retry
                      label="Retry progress"
                      onPress={onRetryMonth}
                      styles={styles}
                    />
                  )}
                </>
              )}
            </View>
          )}
          {calendarAvailable && error && !waitingForSync && (
            <Text accessibilityRole="alert" style={styles.warning}>
              Your activity may be out of date.{' '}
              <Retry
                label="Retry progress"
                onPress={onRetryMonth}
                styles={styles}
              />
            </Text>
          )}
          <View testID="progress-weekdays" style={styles.weekdays}>
            {weekdays.map((name, index) => (
              <Text key={index} style={styles.weekday}>
                {name}
              </Text>
            ))}
          </View>
          <View
            testID="progress-calendar-grid"
            style={[
              styles.grid,
              !calendarAvailable &&
                !skeletonLoading &&
                styles.unavailableCalendar,
            ]}
          >
            {bands.map((band) => (
              <StreakBand key={band.start} band={band} visible={focused} />
            ))}
            {cells.map((date, index) => {
              if (skeletonLoading)
                return (
                  <View key={date ?? `gap-${index}`} style={styles.cell}>
                    <ProgressSkeleton
                      testID="progress-calendar-skeleton"
                      animation={shimmer}
                      style={styles.calendarSkeleton}
                    />
                  </View>
                );
              if (!date)
                return <View key={`gap-${index}`} style={styles.cell} />;
              const count = counts.get(date) ?? 0;
              const journalSaved = journalDates?.includes(date) ?? false;
              const active = isActive(date);
              const today = date === data?.today;
              const selected = date === selectedDate;
              const future = !data || date > data.today;
              return (
                <View
                  key={date}
                  testID={`calendar-cell-${date}`}
                  style={styles.cell}
                >
                  <Pressable
                    accessibilityRole={active ? 'button' : undefined}
                    accessibilityLabel={
                      journalSaved && !count
                        ? `${dayLabel(date)}, saved journal entry`
                        : calendarAvailable
                          ? `${dayLabel(date)}${today ? ', today' : ''}, ${count} ${count === 1 ? 'rep' : 'reps'}`
                          : `${dayLabel(date)}, activity unavailable`
                    }
                    accessibilityState={{
                      disabled: !active || future,
                      selected,
                    }}
                    disabled={!active || future}
                    hitSlop={6}
                    onPress={() => {
                      feedback('selection');
                      onOpenDay(date);
                    }}
                    style={[
                      styles.day,
                      today && styles.today,
                      today && !active && styles.todayAlone,
                    ]}
                  >
                    {today && <TodayFill />}
                    <Text
                      style={[
                        styles.dayNumber,
                        active || today
                          ? styles.activeNumber
                          : future
                            ? styles.futureNumber
                            : styles.idleNumber,
                      ]}
                    >
                      {Number(date.slice(-2))}
                    </Text>
                    {active && count > 0 && (
                      <View
                        testID={`rep-badge-${date}`}
                        style={[styles.badge, today && styles.todayBadge]}
                      >
                        <Text style={styles.badgeText}>{count}</Text>
                      </View>
                    )}
                  </Pressable>
                </View>
              );
            })}
          </View>
          <View testID="progress-month-summary" style={styles.monthSummary}>
            {skeletonLoading ? (
              <View>
                <Text
                  aria-hidden
                  style={[styles.summaryNumber, styles.sizingText]}
                >
                  00
                </Text>
                <ProgressSkeleton
                  testID="progress-month-reps-skeleton"
                  animation={shimmer}
                  style={StyleSheet.absoluteFill}
                />
              </View>
            ) : (
              <Text style={styles.summaryNumber}>
                {data?.monthlyReps ?? '—'}
              </Text>
            )}
            <View style={styles.summaryCopy}>
              <Text style={styles.summaryHeading}>
                {data?.monthlyReps === 1 ? 'rep' : 'reps'} this month
              </Text>
              {skeletonLoading ? (
                <View style={styles.activeDaysLoading}>
                  <Text style={styles.summarySub}>on </Text>
                  <View>
                    <Text
                      aria-hidden
                      style={[styles.summarySub, styles.sizingText]}
                    >
                      00
                    </Text>
                    <ProgressSkeleton
                      testID="progress-active-days-skeleton"
                      animation={shimmer}
                      style={StyleSheet.absoluteFill}
                    />
                  </View>
                  <Text style={styles.summarySub}> active days</Text>
                </View>
              ) : (
                <Text style={styles.summarySub}>
                  on {data?.activeDays ?? '—'} active{' '}
                  {data?.activeDays === 1 ? 'day' : 'days'}
                </Text>
              )}
            </View>
            <View style={styles.legend}>
              <View style={styles.legendDot}>
                <Text style={styles.legendBadgeText}>#</Text>
              </View>
              <Text style={styles.legendText}>
                Small numbers{'\n'}show reps
              </Text>
            </View>
          </View>
        </View>
        {(calendarAvailable || skeletonLoading) && (
          <Text style={styles.instruction}>
            {skeletonLoading
              ? 'Tap an active day to see your Openers'
              : data!.totalReps === 0
                ? 'Your first completed Opener will appear here.'
                : data!.monthlyReps
                  ? 'Tap an active day to see your Openers'
                  : 'No completed Openers this month yet.'}
          </Text>
        )}
      </View>
      {/* After the content so VoiceOver reads the heading first. */}
      <SettingsGearCorner testID="progress-settings" />
    </ScrollView>
  );
}
type Styles = (typeof stylesFor)[Appearance];
// Board P1B-S6 lets the 68pt flame reach 8pt past its 40pt box, toward the
// number. Web flex would otherwise shrink the svg to the box.
const flameGlyph = { flexShrink: 0, marginVertical: -5, marginRight: -8 };
function Flame() {
  const gradient = `progress-flame-${useId().replace(/:/g, '')}`;
  return (
    <Svg
      width={68}
      height={68}
      viewBox="0 0 24 24"
      testID="progress-metric-icon-streak"
      aria-hidden
      style={flameGlyph}
    >
      <Defs>
        <LinearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" {...stopPaint('#F2A882')} />
          <Stop offset="1" {...stopPaint('#D9714F')} />
        </LinearGradient>
      </Defs>
      <Path
        d="M12 1.8c.9 3.2 6.2 5.6 6.2 11.6a6.2 6.2 0 01-12.4 0c0-2.6 1.3-4.4 2.8-5.6.2 1.9 1 3 2.2 3.5-.5-3.6.1-6.6 1.2-9.5z"
        fill={`url(#${gradient})`}
      />
      <Path
        d="M12 12.2c1.4 1.3 2.6 2.6 2.6 4.4a2.6 2.6 0 01-5.2 0c0-1.8 1.2-3.1 2.6-4.4z"
        fill={palette.peach}
      />
    </Svg>
  );
}
function Metric({
  id,
  label,
  value,
  unit = false,
  loading,
  shimmer,
  styles,
}: {
  id: 'best' | 'reps';
  label: string;
  value: number | null;
  unit?: boolean;
  loading: boolean;
  shimmer: Animated.Value | null;
  styles: Styles;
}) {
  return (
    <View testID={`progress-metric-${id}`} style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      {loading ? (
        <View>
          <Text aria-hidden style={[styles.metricValue, styles.sizingText]}>
            {unit ? '0 days' : '00'}
          </Text>
          <ProgressSkeleton
            testID={`progress-metric-skeleton-${id}`}
            animation={shimmer}
            style={StyleSheet.absoluteFill}
          />
        </View>
      ) : (
        <Text testID={`progress-value-${id}`} style={styles.metricValue}>
          {value === null ? '—' : unit ? `${value} ${days(value)}` : value}
        </Text>
      )}
    </View>
  );
}
function MonthButton({
  label,
  path,
  onPress,
  styles,
  color,
  trailing = false,
}: {
  label: string;
  path: string;
  onPress: () => void;
  styles: Styles;
  color: string;
  trailing?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.arrow, trailing && styles.trailingArrow]}
    >
      <View style={styles.arrowCircle}>
        <Svg width={16} height={16} viewBox="0 0 24 24" aria-hidden>
          <Path
            d={path}
            fill="none"
            stroke={color}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
    </Pressable>
  );
}
function Retry({
  label,
  onPress,
  styles,
}: {
  label: string;
  onPress?: (() => void) | undefined;
  styles: Styles;
}) {
  if (!onPress) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.retry}
    >
      <Text style={styles.retryText}>Retry</Text>
    </Pressable>
  );
}

/**
 * Board P1C fills today with a closest-side radial inside its 3pt ring. A
 * theme with no such fill keeps the cell's `chip` background.
 */
function TodayFill() {
  const { colors } = useTheme();
  const id = `today-fill-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`;
  const stops = colors.progress.todayFill;
  if (!stops) return null;
  const size = DAY - 6;
  return (
    <Svg
      testID="calendar-today-fill"
      aria-hidden
      pointerEvents="none"
      width={size}
      height={size}
      style={todayFillPosition}
    >
      <Defs>
        <RadialGradient
          id={id}
          gradientUnits="userSpaceOnUse"
          cx={size / 2}
          cy={size / 2}
          r={size / 2}
        >
          {stops.map((stop) => (
            <Stop
              key={stop.offset}
              offset={stop.offset}
              {...stopPaint(stop.color)}
            />
          ))}
        </RadialGradient>
      </Defs>
      <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
    </Svg>
  );
}

const todayFillPosition = { position: 'absolute', top: 0, left: 0 } as const;
const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    scroll: { flexGrow: 1, alignItems: 'center' },
    content: {
      width: '100%',
      maxWidth: layout.maxContentWidth,
      paddingHorizontal: 20,
    },
    // Board P1B-S6FNT keeps the title for screen readers only.
    hiddenHeading: {
      position: 'absolute',
      width: 1,
      height: 1,
      overflow: 'hidden',
    },
    streak: {
      flexDirection: 'column-reverse',
      alignItems: 'center',
      marginTop: 22,
    },
    streakValueRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    flame: {
      width: 40,
      height: 58,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
    },
    streakValue: {
      left: -4,
      fontFamily: fontFamilies.display,
      fontWeight: '700',
      fontSize: 58,
      lineHeight: 66,
      letterSpacing: -1.5,
      color: colors.text,
    },
    streakLabel: {
      marginTop: 4,
      fontFamily: fontFamilies.bold,
      fontSize: 11,
      lineHeight: 11,
      letterSpacing: 1.8,
      textTransform: 'uppercase',
      color: colors.progress.streakLabel,
    },
    stats: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 29,
      paddingHorizontal: 28,
    },
    statsDivider: {
      width: 1,
      height: 34,
      backgroundColor: colors.progress.divider,
    },
    metric: {
      flex: 1,
      flexDirection: 'column-reverse',
      alignItems: 'center',
      gap: 4,
      minWidth: 0,
    },
    metricLabel: {
      fontFamily: fontFamilies.semibold,
      fontSize: 10.5,
      lineHeight: 11,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
      color: colors.progress.metricLabel,
      textAlign: 'center',
    },
    metricValue: {
      fontFamily: fontFamilies.display,
      fontWeight: '700',
      fontSize: 26,
      lineHeight: 30,
      color: colors.text,
      textAlign: 'center',
    },
    monthHeader: {
      minHeight: 44,
      marginTop: 32,
      paddingLeft: 4,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    monthTitle: {
      fontFamily: fontFamilies.display,
      fontSize: 24,
      fontWeight: '700',
      letterSpacing: -0.3,
      color: colors.progress.calendarText,
    },
    monthButtons: {
      flexDirection: 'row',
      alignItems: 'center',
      marginRight: -1,
    },
    arrow: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    // The 44pt targets overlap so the 34pt circles sit 8pt apart.
    trailingArrow: { marginLeft: -2 },
    arrowCircle: {
      width: 34,
      height: 34,
      borderRadius: 17,
      borderWidth: 1.5,
      borderColor: colors.progress.monthButtonBorder,
      backgroundColor: colors.progress.monthButton,
      alignItems: 'center',
      justifyContent: 'center',
    },
    weekdays: { flexDirection: 'row', marginTop: 13 },
    weekday: {
      width: '14.2857%',
      textAlign: 'center',
      color: colors.progress.weekday,
      fontFamily: fontFamilies.bold,
      fontSize: 11,
      letterSpacing: 0.6,
      lineHeight: 11,
    },
    grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 7 },
    unavailableCalendar: { opacity: 0.45 },
    calendarSkeleton: { width: DAY, height: DAY, borderRadius: DAY / 2 },
    sizingText: { opacity: 0 },
    activeDaysLoading: { flexDirection: 'row', alignItems: 'center' },
    cell: {
      width: '14.2857%',
      alignItems: 'center',
      justifyContent: 'center',
      height: 50,
    },
    day: {
      width: DAY,
      height: DAY,
      borderRadius: DAY / 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    today: {
      borderWidth: 3,
      borderColor: colors.primary,
      boxShadow: colors.progress.todayGlow,
    },
    // On a joined run the band already fills today.
    todayAlone: { backgroundColor: colors.chip },
    dayNumber: { fontFamily: fontFamilies.medium, fontSize: 14 },
    idleNumber: { color: colors.progress.idleDay },
    futureNumber: { color: colors.faintText },
    activeNumber: {
      color: colors.progress.calendarText,
      fontFamily: fontFamilies.bold,
    },
    badge: {
      position: 'absolute',
      top: -4,
      right: -4,
      minWidth: 17,
      height: 17,
      borderRadius: 9,
      paddingHorizontal: 4,
      backgroundColor: colors.primary,
      boxShadow: `0 0 0 2px ${colors.background}`,
      alignItems: 'center',
      justifyContent: 'center',
    },
    // Today's 3pt ring moves the badge's origin in, so it sits where the others do.
    todayBadge: { top: -7, right: -7 },
    badgeText: {
      color: colors.onPrimary,
      fontFamily: fontFamilies.bold,
      fontSize: 10,
    },
    monthSummary: {
      minHeight: 72,
      marginTop: 22,
      marginHorizontal: 4,
      paddingHorizontal: 14,
      borderRadius: 20,
      borderWidth: 1.5,
      borderColor: colors.progress.summaryBorder,
      backgroundColor: colors.panel,
      ...(colors.progress.summaryShadow && {
        boxShadow: colors.progress.summaryShadow,
      }),
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    summaryNumber: {
      color: colors.progress.summaryNumber,
      fontFamily: fontFamilies.display,
      fontSize: 36,
      fontWeight: '700',
      letterSpacing: -1,
    },
    summaryCopy: { flex: 1, gap: 4 },
    summaryHeading: {
      color: colors.text,
      fontFamily: fontFamilies.bold,
      fontSize: 15,
    },
    summarySub: {
      color: colors.progress.summaryText,
      fontFamily: fontFamilies.medium,
      fontSize: 13,
    },
    legend: {
      alignSelf: 'stretch',
      marginVertical: 16,
      borderLeftWidth: 1,
      borderLeftColor: colors.progress.legendRule,
      paddingLeft: 11,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    legendDot: {
      backgroundColor: colors.primary,
      borderRadius: 11,
      width: 22,
      height: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    legendBadgeText: {
      color: colors.onPrimary,
      fontFamily: fontFamilies.bold,
      fontSize: 12,
    },
    legendText: {
      color: colors.progress.summaryText,
      fontFamily: fontFamilies.medium,
      fontSize: 10.5,
      lineHeight: 14,
    },
    instruction: {
      color: colors.progress.hint,
      fontFamily: fontFamilies.medium,
      fontSize: 13,
      lineHeight: 18,
      textAlign: 'center',
      marginTop: 16,
    },
    state: { paddingVertical: 12, alignItems: 'center', gap: 4 },
    stateText: {
      fontFamily: fontFamilies.regular,
      fontSize: 16,
      lineHeight: 24,
      color: colors.text,
      textAlign: 'center',
    },
    retry: {
      minWidth: 44,
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 8,
    },
    retryText: {
      fontFamily: fontFamilies.medium,
      fontSize: 15,
      lineHeight: 20,
      color: colors.text,
      textDecorationLine: 'underline',
    },
    warning: {
      fontFamily: fontFamilies.regular,
      fontSize: 12,
      lineHeight: 18,
      color: colors.text,
      paddingVertical: 8,
    },
  });
const stylesFor = {
  light: createStyles(themes.light.colors),
  dark: createStyles(themes.dark.colors),
};
