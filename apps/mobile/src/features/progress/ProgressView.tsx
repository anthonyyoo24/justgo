import { useId, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, {
  Defs,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { useTheme } from '../../platform/appearance/appearance';
import { DaySheet, type ProgressDay } from './day-details/DaySheet';
import {
  ProgressCalendar,
  type ProgressCalendarProps,
} from './calendar/ProgressCalendar';
export type ProgressViewProps = ProgressCalendarProps & {
  sheetAccessory?: ReactNode;
  day?: ProgressDay | undefined;
  dayLoading?: boolean;
  dayError?: boolean;
  loadMoreError?: boolean;
  hasMore?: boolean;
  loadingMore?: boolean;
  fetchingDay?: boolean;
  insetTop?: boolean;
  onCloseDay: () => void;
  onRetryDay?: (() => void) | undefined;
  onLoadMore?: (() => void) | undefined;
  dayConnectionRequired?: boolean;
  editingId?: string | null | undefined;
  editor?: ReactNode;
  onEditorOpened?: (() => void) | undefined;
  onEditReflection?: ((id: string) => void) | undefined;
  beforeClose?: ((work: () => void) => void) | undefined;
  paginationKey?: string | null | undefined;
};

export function ProgressView({
  sheetAccessory,
  month,
  journalDates,
  data,
  loading = false,
  updatingMonth = false,
  error = false,
  selectedDate,
  day,
  dayLoading = false,
  dayError = false,
  loadMoreError = false,
  hasMore = false,
  loadingMore = false,
  fetchingDay = false,
  insetTop = true,
  onMonth,
  onOpenDay,
  onCloseDay,
  onRetryMonth,
  onRetryDay,
  onLoadMore,
  connectionRequired,
  summaryLoading,
  summaryError,
  waitingForSync,
  dayConnectionRequired,
  editingId,
  editor,
  onEditorOpened,
  onEditReflection,
  beforeClose,
  paginationKey,
}: ProgressViewProps) {
  const { colors } = useTheme();
  return (
    <SafeAreaView
      testID="progress-screen"
      edges={insetTop ? ['top', 'left', 'right'] : ['left', 'right']}
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <Backdrop />
      <ProgressCalendar
        month={month}
        journalDates={journalDates}
        data={data}
        loading={loading}
        updatingMonth={updatingMonth}
        error={error}
        selectedDate={selectedDate}
        onMonth={onMonth}
        onOpenDay={onOpenDay}
        onRetryMonth={onRetryMonth}
        connectionRequired={connectionRequired ?? false}
        summaryLoading={summaryLoading ?? (!data && loading && !error)}
        summaryError={summaryError ?? false}
        waitingForSync={waitingForSync ?? false}
      />
      <DaySheet
        key={selectedDate ?? 'closed'}
        topAccessory={sheetAccessory}
        date={selectedDate}
        day={day}
        loading={dayLoading}
        error={dayError}
        loadMoreError={loadMoreError}
        hasMore={hasMore}
        loadingMore={loadingMore}
        fetching={fetchingDay}
        onClose={onCloseDay}
        onRetry={onRetryDay}
        onLoadMore={onLoadMore}
        connectionRequired={dayConnectionRequired ?? false}
        editingId={editingId}
        editor={editor}
        onEditorOpened={onEditorOpened}
        onEditReflection={onEditReflection}
        beforeClose={beforeClose}
        paginationKey={paginationKey}
      />
    </SafeAreaView>
  );
}

// The ground gradient, a soft glow at the top and a warmer one behind the
// current streak.
function Backdrop() {
  const { colors } = useTheme();
  const id = useId().replace(/:/g, '');
  const [top, middle, bottom] = colors.backgroundGradient;
  return (
    <View testID="progress-backdrop" aria-hidden style={styles.backdrop}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={`ground-${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={top} />
            <Stop offset="0.42" stopColor={middle} />
            <Stop offset="1" stopColor={bottom} />
          </LinearGradient>
          <RadialGradient
            id={`top-glow-${id}`}
            cx="50%"
            cy="0%"
            rx="80%"
            ry="40%"
          >
            <Stop
              offset="0"
              stopColor={colors.backgroundGlow}
              stopOpacity="0.6"
            />
            <Stop
              offset="1"
              stopColor={colors.backgroundGlow}
              stopOpacity="0"
            />
          </RadialGradient>
          <RadialGradient
            id={`streak-glow-${id}`}
            cx="50%"
            cy="190"
            rx="160"
            ry="110"
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0" stopColor={colors.glow} stopOpacity="0.55" />
            <Stop offset="1" stopColor={colors.glow} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#ground-${id})`} />
        <Rect width="100%" height="100%" fill={`url(#top-glow-${id})`} />
        <Rect width="100%" height="100%" fill={`url(#streak-glow-${id})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
});
