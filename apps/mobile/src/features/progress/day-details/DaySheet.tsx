import {
  useCallback,
  useContext,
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
import Reanimated, { useAnimatedStyle } from 'react-native-reanimated';
import {
  useSheetMotion,
  type SheetSwipe,
} from '../../../platform/modals/useSheetMotion';
import { useReduceMotion } from '../../../platform/motion/motion';
import {
  SafeAreaInsetsContext,
  initialWindowMetrics,
} from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { SheetMaterial } from '../../../components/sheets/SheetMaterial';
import type { ProgressEntry } from '../types';
import { fontFamilies, typography } from '../../../theme/tokens';
import { useTheme } from '../../../platform/appearance/appearance';
import { dayLabel } from '../calendar-dates';
import { ProgressEntryRow } from './entries/ProgressEntryRow';
import { DayEntryList } from './entries/DayEntryList';
import {
  DayReflectionViewport,
  DayReflectionWritingStart,
  liftsSheet,
  useDayReflectionKeyboard,
} from './useDayReflectionKeyboard';
import { useDaySheetDrag } from './sheet-motion/useDaySheetDrag';
import { DaySheetHandle } from './sheet-motion/DaySheetHandle';
export type ProgressDay = {
  date: string;
  totalReps: number | null;
  entries: ProgressEntry[];
};
// Anthony asked for the date on one line at full size. The longest date,
// "Wednesday, September 10", measures 275 wide in 23pt Baskerville Bold and
// fits the 331 a 375 wide phone leaves at up to about 27.6pt, so Dynamic Type
// may grow it 15% (26.5pt, 317 wide) and keeps a margin for rounding.
const dayTitleMaxScale = 1.15;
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
        numberOfLines={1}
        maxFontSizeMultiplier={dayTitleMaxScale}
        style={[styles.dayTitle, { color: colors.text }]}
      >
        {label}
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
  // Expo Router's native tabs give each tab its own safe-area provider, whose
  // bottom inset counts the tab bar (83pt). This Modal covers the tab bar, so
  // on iOS the panel pads only the window's home indicator. The tab's inset
  // left a 49pt band under the last entry.
  const homeIndicator =
    (Platform.OS === 'ios' ? initialWindowMetrics?.insets.bottom : undefined) ??
    insets?.bottom ??
    0;
  const keyboard = useDayReflectionKeyboard(editingId, reduceMotion);
  const { keyboardLift, editorRef, spaceRef, sheetTopRef, revealEditor } =
    keyboard;
  // The list scrolls the open form into view, measuring it in this wrapper.
  // On iOS that happens only as the keyboard comes up.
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
      ) : (
        editor
      ),
    [editor, editorRef, revealEditor],
  );
  const editorOpened = useCallback(() => {
    onEditorOpened?.();
    revealEditor();
  }, [onEditorOpened, revealEditor]);
  // On iOS a spacer under the sheet rises with the keyboard on the UI thread,
  // and the home-indicator pad shrinks as it does, so the sheet's content
  // never sits lower than the keyboard or the home indicator. Elsewhere the
  // window makes room for the keyboard, and the pad goes while it is up.
  const restingPad = !liftsSheet && keyboard.sheetLifted ? 0 : homeIndicator;
  const liftStyle = useAnimatedStyle(() => ({ height: keyboardLift.get() }));
  const padStyle = useAnimatedStyle(() => ({
    height: Math.max(0, restingPad - keyboardLift.get()),
  }));
  const {
    offset: sheetOffset,
    open,
    close: animateClose,
    closeFromSwipe: slideFromSwipe,
    isClosing,
    backdropVisible,
  } = useSheetMotion(date !== null, finishClose, reduceMotion);
  const { height } = useWindowDimensions();
  const close = useCallback(
    () => (beforeClose ? beforeClose(animateClose) : animateClose()),
    [beforeClose, animateClose],
  );
  const closeFromSwipe = useCallback(
    (swipe: SheetSwipe) => {
      // A close the owner holds back runs later, from rest.
      let now = true;
      const work = () => (now ? slideFromSwipe(swipe) : animateClose());
      if (beforeClose) beforeClose(work);
      else work();
      now = false;
    },
    [beforeClose, animateClose, slideFromSwipe],
  );
  const drag = useDaySheetDrag({
    visible: date !== null,
    windowHeight: height,
    topInset: insets?.top ?? 0,
    bottomInset: insets?.bottom ?? 0,
    keyboardVisible: keyboard.sheetLifted,
    fallbackHeight: connectionRequired || error ? 470 : 360,
    hasMore,
    reduceMotion,
    offset: sheetOffset,
    close: closeFromSwipe,
    isClosing,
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
      <View
        style={{ flex: 1 }}
        accessibilityViewIsModal
        onAccessibilityEscape={close}
      >
        {topAccessory}
        <View
          testID="day-sheet-keyboard-viewport"
          style={[styles.modalRoot, { paddingTop: insets?.top ?? 0 }]}
        >
          {/* Measures the space above where the keyboard comes to rest, once
              per keyboard change, while the spacer below moves every frame. */}
          <View
            testID="day-sheet-measure"
            pointerEvents="none"
            onLayout={drag.onAvailableLayout}
            style={[
              styles.measure,
              { top: insets?.top ?? 0, bottom: keyboard.keyboardInset },
            ]}
          />
          <Pressable
            testID="day-sheet-backdrop"
            accessibilityRole="button"
            accessibilityLabel="Close day details"
            // VoiceOver activates the backdrop through this action, not a
            // tap at its center, which the sheet may cover.
            accessibilityActions={[{ name: 'activate' }]}
            onAccessibilityAction={close}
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
            ref={spaceRef}
            testID="day-sheet-space"
            pointerEvents="box-none"
            style={styles.sheetSpace}
          >
            {/* The panel pads the home indicator itself. A SafeAreaView here
                has no provider above it inside the Modal, so it remeasured its
                inset natively as the keyboard lifted it. */}
            <Animated.View
              testID="day-sheet-panel"
              onLayout={open}
              style={[
                styles.sheet,
                {
                  backgroundColor: colors.groundSheet.fill[1],
                  boxShadow: colors.groundSheet.shadow,
                  transform: [{ translateY: sheetOffset }],
                },
              ]}
            >
              {/* The sheet's fill runs on below it, so no gap above the
                  rising keyboard ever shows the screen behind. */}
              <View
                testID="day-sheet-skirt"
                pointerEvents="none"
                style={[
                  styles.skirt,
                  { height, backgroundColor: colors.groundSheet.fill[1] },
                ]}
              />
              <SheetMaterial
                fill={colors.groundSheet.fill}
                glow={colors.groundSheet.glow}
                testID="day-sheet"
              />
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
              {/* Keep JS-driven layout sizing off the native entrance/exit host. */}
              {/* It shrinks to fit above the keyboard as the space does. */}
              <Animated.View
                testID="day-sheet-size"
                style={[styles.size, { height: drag.height }]}
              >
                <View
                  ref={sheetTopRef}
                  onLayout={drag.onHeaderLayout}
                  testID="day-sheet-header"
                >
                  <DaySheetHandle controls={drag} />
                  {/* The date and rep count move the sheet like its top bar. */}
                  <View
                    testID="day-sheet-header-drag"
                    // A flattened view would leave the date's touches to the
                    // header, which has no drag.
                    collapsable={false}
                    {...drag.headerPanHandlers}
                  >
                    {date && <DayHeading date={date} />}
                    {day && (
                      <Text
                        style={[
                          styles.repCount,
                          { color: colors.sectionLabel },
                        ]}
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
                    <DayReflectionWritingStart.Provider
                      value={keyboard.writingRef}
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
                    </DayReflectionWritingStart.Provider>
                  </DayReflectionViewport.Provider>
                ) : null}
              </Animated.View>
              <Reanimated.View testID="day-sheet-home-pad" style={padStyle} />
            </Animated.View>
          </View>
          <Reanimated.View testID="day-sheet-keyboard-lift" style={liftStyle} />
        </View>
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
  // The top gap matches the 12 that daySheetHeights keeps below the top inset.
  sheetSpace: { flex: 1, justifyContent: 'flex-end', paddingTop: 12 },
  measure: { position: 'absolute', left: 0, right: 0 },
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
  skirt: { position: 'absolute', top: '100%', left: 0, right: 0 },
  size: { flexShrink: 1, minHeight: 0 },
  edge: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 32,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
  },
  // Board D2 sets the title 22 below the grabber, so it rises into the 44
  // grip target, which keeps its touches through pointerEvents none. With no
  // close button, the date centers across the sheet's full content width.
  dayHeading: { marginTop: -6 },
  dayTitle: {
    fontFamily: fontFamilies.display,
    // Anthony asked for the date 4pt bigger than board D2's 19.
    fontSize: 23,
    lineHeight: 27,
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
