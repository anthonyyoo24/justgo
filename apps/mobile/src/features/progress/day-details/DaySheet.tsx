import {
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  KeyboardAvoidingView,
  Modal,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSheetMotion } from '../../../platform/modals/useSheetMotion';
import { useReduceMotion } from '../../../platform/motion/motion';
import {
  SafeAreaView,
  SafeAreaInsetsContext,
} from 'react-native-safe-area-context';
import Svg, {
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import type { ProgressEntry } from '../types';
import { fontFamilies, spacing, typography } from '../../../theme/tokens';
import { useTheme } from '../../../platform/appearance/appearance';
import { dayLabel } from '../calendar-dates';
import { ProgressEntryRow } from './entries/ProgressEntryRow';
import { DayEntryList } from './entries/DayEntryList';
import {
  DayReflectionViewport,
  useDayReflectionKeyboard,
} from './useDayReflectionKeyboard';
import { useDaySheetDrag } from './sheet-motion/useDaySheetDrag';
import { DaySheetHandle } from './sheet-motion/DaySheetHandle';
import { stopPaint } from '../../../theme/stop-paint';
export type ProgressDay = {
  date: string;
  totalReps: number | null;
  entries: ProgressEntry[];
};
const AnimatedSafeAreaView = Animated.createAnimatedComponent(SafeAreaView);
const closeTargetSize = 56 * 0.8;
const closeCircleSize = 36;
const closeIconSize = 16;
// Board D2: the 36 circle sits 18 from the right and 27 below the sheet top.
const closeInset = (closeTargetSize - closeCircleSize) / 2;
function RetryArrow({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 20 20" aria-hidden>
      <Path
        d="M16.6 8.2a6.8 6.8 0 0 0-11.7-2.9L3 7.2m0-3.5v3.5h3.5M3.4 11.8a6.8 6.8 0 0 0 11.7 2.9l1.9-1.9m0 3.5v-3.5h-3.5"
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function DisconnectedPlugs() {
  return (
    <Image
      testID="day-initial-error-illustration"
      source={require('../../../../assets/illustrations/disconnected-plugs.png')}
      style={styles.initialErrorIllustration}
      resizeMode="contain"
      aria-hidden
    />
  );
}

/** The board's fill and the soft peach glow near the top edge. */
function SheetMaterial() {
  const { colors } = useTheme();
  const id = useId().replace(/:/g, '');
  const { fill, glow } = colors.groundSheet;
  return (
    <View
      testID="day-sheet-material"
      aria-hidden
      pointerEvents="none"
      style={styles.material}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={`fill-${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" {...stopPaint(fill[0])} />
            <Stop offset="1" {...stopPaint(fill[1])} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#fill-${id})`} />
      </Svg>
      {/* The box carries the board's offsets, so the glow centers on the
          sheet. A sized Svg would keep the sheet's width and sit 40 left. */}
      <View testID="day-sheet-glow" style={styles.glow}>
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id={`glow-${id}`} cx="50%" cy="50%" r="50%">
              {glow.map((stop) => (
                <Stop
                  key={stop.offset}
                  offset={stop.offset}
                  {...stopPaint(stop.color)}
                />
              ))}
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#glow-${id})`} />
        </Svg>
      </View>
    </View>
  );
}

function DayHeading({ date }: { date: string }) {
  const { colors } = useTheme();
  const label = dayLabel(date);
  return (
    <View
      testID="day-title-text-layer"
      pointerEvents="none"
      style={styles.dayHeading}
    >
      <Text
        accessibilityRole="header"
        accessibilityLabel={label}
        style={[styles.dayTitle, { color: colors.text }]}
      >
        {label.replace(/ (\d+)$/, '\u00a0$1')}
      </Text>
    </View>
  );
}

export function DaySheet({
  topAccessory,
  date,
  day,
  loading,
  error,
  loadMoreError,
  hasMore,
  loadingMore,
  fetching,
  onClose,
  onRetry,
  onLoadMore,
  connectionRequired = false,
  editingId,
  editor,
  onEditorOpened,
  onEditReflection,
  beforeClose,
  paginationKey,
}: {
  topAccessory?: ReactNode;
  date: string | null;
  day?: ProgressDay | undefined;
  loading: boolean;
  error: boolean;
  loadMoreError: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  fetching: boolean;
  onClose: () => void;
  onRetry?: (() => void) | undefined;
  onLoadMore?: (() => void) | undefined;
  connectionRequired?: boolean;
  editingId?: string | null | undefined;
  editor?: ReactNode;
  onEditorOpened?: (() => void) | undefined;
  onEditReflection?: ((id: string) => void) | undefined;
  beforeClose?: ((work: () => void) => void) | undefined;
  paginationKey?: string | null | undefined;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const actions = useRef({ beforeClose, onEditReflection });
  useLayoutEffect(() => {
    actions.current = { beforeClose, onEditReflection };
  }, [beforeClose, onEditReflection]);
  const toggleEntry = useCallback((id: string) => {
    const toggle = () => setExpanded((current) => (current === id ? null : id));
    if (actions.current.beforeClose) actions.current.beforeClose(toggle);
    else toggle();
  }, []);
  const editEntry = useCallback((id: string) => {
    setExpanded(id);
    actions.current.onEditReflection?.(id);
  }, []);
  const lastRequestedCount = useRef<string | number | null>(null);
  const finishClose = useCallback(() => {
    setExpanded(null);
    onClose();
  }, [onClose]);
  const reduceMotion = useReduceMotion();
  const { colors } = useTheme();
  const insets = useContext(SafeAreaInsetsContext);
  const keyboard = useDayReflectionKeyboard(editingId, reduceMotion);
  const { editorRef, revealEditor } = keyboard;
  const visibleEditor = useMemo(
    () =>
      editor ? (
        <View
          ref={editorRef}
          collapsable={false}
          onLayout={revealEditor}
          onFocus={revealEditor}
        >
          {editor}
        </View>
      ) : null,
    [editor, editorRef, revealEditor],
  );
  const editorOpened = useCallback(() => {
    onEditorOpened?.();
    revealEditor();
  }, [onEditorOpened, revealEditor]);
  const {
    offset: sheetOffset,
    open,
    close: animateClose,
    backdropVisible,
  } = useSheetMotion(date !== null, finishClose, reduceMotion);
  const { height } = useWindowDimensions();
  const close = useCallback(
    () => (beforeClose ? beforeClose(animateClose) : animateClose()),
    [beforeClose, animateClose],
  );
  const drag = useDaySheetDrag({
    visible: date !== null,
    windowHeight: height,
    topInset: insets?.top ?? 0,
    bottomInset: insets?.bottom ?? 0,
    keyboardVisible: keyboard.keyboardVisible,
    fallbackHeight: connectionRequired || error ? 470 : 360,
    hasMore,
    reduceMotion,
  });
  const { onContentLayout, onFirstRowHeightChange } = drag;
  const hasDayContent = !!day && !connectionRequired;
  useLayoutEffect(() => {
    if (!hasDayContent) {
      onContentLayout(0, false);
      onFirstRowHeightChange(0);
    }
  }, [hasDayContent, onContentLayout, onFirstRowHeightChange]);
  const loadNearEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!day || !hasMore || fetching || loadMoreError || !onLoadMore) return;
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    if (
      contentOffset.y <= 0 ||
      contentOffset.y + layoutMeasurement.height < contentSize.height - 160 ||
      lastRequestedCount.current === (paginationKey ?? day.entries.length)
    )
      return;
    lastRequestedCount.current = paginationKey ?? day.entries.length;
    onLoadMore();
  };
  const canEdit = !!onEditReflection;
  const entryCount = day?.entries.length ?? 0;
  const renderEntry = useCallback(
    ({ item: entry, index }: { item: ProgressEntry; index: number }) => (
      <ProgressEntryRow
        entry={entry}
        index={index}
        last={!hasMore && index === entryCount - 1}
        expanded={expanded === entry.attemptId || editingId === entry.attemptId}
        reduceMotion={reduceMotion}
        onEdit={canEdit ? editEntry : undefined}
        editor={editingId === entry.attemptId ? visibleEditor : undefined}
        editing={editingId === entry.attemptId}
        onEditorOpened={
          editingId === entry.attemptId ? editorOpened : undefined
        }
        onToggle={toggleEntry}
        onSummaryHeightChange={index === 0 ? onFirstRowHeightChange : undefined}
      />
    ),
    [
      entryCount,
      hasMore,
      expanded,
      editingId,
      reduceMotion,
      canEdit,
      editEntry,
      visibleEditor,
      editorOpened,
      toggleEntry,
      onFirstRowHeightChange,
    ],
  );
  return (
    <Modal
      visible={date !== null}
      transparent
      animationType="none"
      onShow={open}
      onRequestClose={close}
      statusBarTranslucent
    >
      <View style={{ flex: 1 }} accessibilityViewIsModal>
        {topAccessory}
        <KeyboardAvoidingView
          testID="day-sheet-keyboard-viewport"
          style={[styles.modalRoot, { paddingTop: insets?.top ?? 0 }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            testID="day-sheet-backdrop"
            accessibilityRole="button"
            accessibilityLabel="Close day details"
            onPress={close}
            style={[
              styles.backdrop,
              {
                backgroundColor: backdropVisible
                  ? colors.groundSheet.scrim
                  : 'transparent',
              },
            ]}
          />
          <View
            testID="day-sheet-space"
            pointerEvents="box-none"
            onLayout={drag.onAvailableLayout}
            style={styles.sheetSpace}
          >
            <AnimatedSafeAreaView
              testID="day-sheet-panel"
              onLayout={open}
              edges={['bottom']}
              style={[
                styles.sheet,
                {
                  backgroundColor: colors.groundSheet.fill[1],
                  boxShadow: colors.groundSheet.shadow,
                  transform: [{ translateY: sheetOffset }],
                },
              ]}
            >
              <SheetMaterial />
              {/* The edge draws over the panel so it adds no layout height. */}
              <View
                testID="day-sheet-edge"
                pointerEvents="none"
                style={[
                  styles.edge,
                  {
                    borderColor: colors.groundSheet.edge,
                    borderTopWidth: colors.groundSheet.edgeWidth,
                  },
                ]}
              />
              <Pressable
                testID="day-sheet-close"
                accessibilityRole="button"
                accessibilityLabel="Close day details"
                onPress={close}
                style={styles.close}
              >
                <View
                  pointerEvents="none"
                  style={[
                    styles.closeCircle,
                    {
                      borderColor: colors.groundSheet.controlBorder,
                      backgroundColor: colors.groundSheet.controlFill,
                    },
                  ]}
                >
                  <Svg
                    testID="day-sheet-close-icon"
                    width={closeIconSize}
                    height={closeIconSize}
                    viewBox="0 0 24 24"
                    aria-hidden
                    pointerEvents="none"
                  >
                    <Path
                      d="M6 6l12 12M18 6L6 18"
                      fill="none"
                      stroke={colors.text}
                      strokeWidth={2.3}
                      strokeLinecap="round"
                    />
                  </Svg>
                </View>
              </Pressable>
              {/* Keep JS-driven layout sizing off the native entrance/exit host. */}
              <Animated.View
                testID="day-sheet-size"
                style={{ height: drag.height }}
              >
                <View onLayout={drag.onHeaderLayout} testID="day-sheet-header">
                  <DaySheetHandle controls={drag} />
                  {date && <DayHeading date={date} />}
                  {day && (
                    <Text
                      style={[styles.repCount, { color: colors.sectionLabel }]}
                    >
                      {day.totalReps === null
                        ? 'Saved journal · Challenge count unavailable'
                        : `${day.totalReps} ${day.totalReps === 1 ? 'rep' : 'reps'}`}
                    </Text>
                  )}
                  <View
                    testID="day-sheet-divider"
                    style={[
                      styles.divider,
                      { backgroundColor: colors.groundBorder },
                    ]}
                  />
                </View>
                {connectionRequired ? (
                  <ScrollView
                    testID="day-offline-state"
                    style={styles.offlineScroll}
                    contentContainerStyle={styles.offlineState}
                  >
                    <DisconnectedPlugs />
                    <Text
                      accessibilityRole="alert"
                      style={[styles.initialErrorTitle, { color: colors.text }]}
                    >
                      You're currently offline
                    </Text>
                    <Text
                      style={[
                        styles.initialErrorBody,
                        { color: colors.mutedText },
                      ]}
                    >
                      Connect to the internet to view this day’s activity.
                    </Text>
                  </ScrollView>
                ) : loading && !day ? (
                  <View style={styles.state}>
                    <ActivityIndicator
                      accessibilityLabel="Loading day details"
                      color={colors.text}
                    />
                    <Text style={[styles.stateText, { color: colors.text }]}>
                      Loading this day…
                    </Text>
                  </View>
                ) : error && !day ? (
                  <ScrollView
                    testID="day-initial-error"
                    style={styles.offlineScroll}
                    contentContainerStyle={styles.initialError}
                  >
                    <DisconnectedPlugs />
                    <Text
                      accessibilityRole="alert"
                      style={[styles.initialErrorTitle, { color: colors.text }]}
                    >
                      Couldn’t load attempts
                    </Text>
                    <Text
                      style={[
                        styles.initialErrorBody,
                        { color: colors.mutedText },
                      ]}
                    >
                      We couldn’t get your challenge attempts. Please try again.
                    </Text>
                    {onRetry && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Try loading attempts again"
                        onPress={onRetry}
                        style={[
                          styles.initialRetry,
                          { backgroundColor: colors.primary },
                        ]}
                      >
                        <RetryArrow color={colors.onPrimary} />
                        <Text
                          style={[
                            styles.initialRetryText,
                            { color: colors.onPrimary },
                          ]}
                        >
                          Try again
                        </Text>
                      </Pressable>
                    )}
                  </ScrollView>
                ) : day ? (
                  <DayReflectionViewport.Provider
                    value={keyboard.viewportHeight}
                  >
                    <DayEntryList
                      key={date}
                      entries={day.entries}
                      renderEntry={renderEntry}
                      scrollRef={keyboard.attachScrollView}
                      onViewportLayout={keyboard.onViewportLayout}
                      onScrollOffsetChange={keyboard.onScrollOffsetChange}
                      onContentLayout={onContentLayout}
                      onScrollBeginDrag={keyboard.cancelReveal}
                      onScroll={loadNearEnd}
                      footer={
                        loadMoreError ? (
                          <View
                            testID="day-load-more-error"
                            style={[
                              styles.moreErrorState,
                              { borderTopColor: colors.groundBorder },
                            ]}
                          >
                            <Text
                              accessibilityRole="alert"
                              style={[
                                styles.moreError,
                                { color: colors.mutedText },
                              ]}
                            >
                              Couldn’t load more attempts
                            </Text>
                            {onRetry && (
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Try loading more attempts again"
                                onPress={onRetry}
                                style={styles.moreRetry}
                              >
                                <RetryArrow color={colors.text} />
                                <Text
                                  style={[
                                    styles.moreRetryText,
                                    { color: colors.text },
                                  ]}
                                >
                                  Try again
                                </Text>
                              </Pressable>
                            )}
                          </View>
                        ) : loadingMore ? (
                          <View
                            testID="day-loading-more"
                            style={styles.moreLoading}
                          >
                            <ActivityIndicator
                              accessibilityLabel="Loading more attempts"
                              color={colors.text}
                              size="small"
                            />
                          </View>
                        ) : null
                      }
                    />
                  </DayReflectionViewport.Provider>
                ) : null}
              </Animated.View>
            </AnimatedSafeAreaView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  offlineScroll: { flexGrow: 1, flexShrink: 1 },
  offlineState: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
  },
  state: { paddingVertical: 12, alignItems: 'center', gap: 4 },
  repCount: {
    fontFamily: fontFamilies.bold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
    textAlign: 'center',
    marginTop: 5,
  },
  // Board D2: the divider runs 20 from each sheet side and 18 below the rep
  // count, and with the list's top margin it sits 20 above the first entry.
  divider: { height: 1, marginTop: 17, marginBottom: 8, marginHorizontal: -2 },
  stateText: { ...typography.body, textAlign: 'center' },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  sheetSpace: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  sheet: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: 22,
    maxHeight: '100%',
    minHeight: 0,
  },
  material: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
  },
  // The board's glow box: 40 past each side, 90 above the edge, 260 tall.
  glow: { position: 'absolute', top: -90, left: -40, right: -40, height: 260 },
  edge: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 32,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
  },
  close: {
    position: 'absolute',
    right: 18 - closeInset,
    top: 27 - closeInset,
    width: closeTargetSize,
    height: closeTargetSize,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  closeCircle: {
    width: closeCircleSize,
    height: closeCircleSize,
    borderRadius: closeCircleSize / 2,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Clear the close button on both sides so a long date stays centered.
  // Board D2 sets the title 22 below the grabber, so it rises into the 44
  // grip target, which keeps its touches through pointerEvents none.
  dayHeading: {
    paddingHorizontal: closeTargetSize - spacing.xs,
    marginTop: -6,
  },
  dayTitle: {
    fontFamily: fontFamilies.display,
    fontSize: 19,
    lineHeight: 23,
    fontWeight: '700',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  initialError: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 24,
  },
  initialErrorIllustration: { width: 250, height: 110 },
  initialErrorTitle: {
    fontFamily: fontFamilies.display,
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 2,
  },
  initialErrorBody: {
    fontFamily: fontFamilies.regular,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 325,
    marginTop: 8,
  },
  initialRetry: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    minWidth: 184,
    minHeight: 48,
    paddingHorizontal: 24,
    borderRadius: 24,
    marginTop: 24,
  },
  initialRetryText: {
    fontFamily: fontFamilies.medium,
    fontSize: 16,
    lineHeight: 20,
  },
  moreErrorState: {
    minHeight: 88,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
  },
  moreError: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  moreRetry: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 16,
  },
  moreRetryText: {
    fontFamily: fontFamilies.medium,
    fontSize: 16,
    lineHeight: 20,
  },
  moreLoading: {
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
