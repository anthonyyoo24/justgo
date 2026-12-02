import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  PanResponder,
  Platform,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type PanResponderGestureState,
  type ViewInstance,
} from 'react-native';
import {
  daySheetDragHeight,
  daySheetHeights,
  daySheetPullCloses,
  daySheetRelease,
  type SheetHeights,
} from './day-sheet-geometry';
import type { SheetSwipe } from '../../../../platform/modals/useSheetMotion';
import {
  createSwipeSpeed,
  isFastSwipe,
} from '../../../../components/sheets/swipe-speed';

type Measurements = {
  available: number;
  header: number;
  firstRow: number;
  content: number;
  complete: boolean;
};
const noMeasurements: Measurements = {
  available: 0,
  header: 0,
  firstRow: 0,
  content: 0,
  complete: false,
};

type Options = {
  visible: boolean;
  windowHeight: number;
  topInset: number;
  bottomInset: number;
  /** Whether the sheet sits on the keyboard. */
  keyboardVisible: boolean;
  fallbackHeight: number;
  hasMore: boolean;
  reduceMotion: boolean;
  /** The sheet's slide, which a drag below the minimum height moves. */
  offset: Animated.Value;
  /**
   * Asks the sheet owner to close from a swipe, which may refuse or wait. The
   * slide away starts at the swipe's speed.
   */
  close: (swipe: SheetSwipe) => void;
  isClosing: () => boolean;
};

/**
 * Resizes the sheet between its minimum and expanded heights from the top bar
 * and the day header. A drag on past the minimum slides the whole sheet down,
 * and lets it close 80 past the minimum. A fast swipe down closes it from any
 * height.
 */
export function useDaySheetDrag(options: Options) {
  const { windowHeight, topInset, bottomInset, fallbackHeight, hasMore } =
    options;
  const [measurements, setMeasurements] = useState(noMeasurements);
  const measured = useRef(noMeasurements);
  const bounds = useMemo(
    () =>
      daySheetHeights({
        availableHeight: measurements.available,
        headerHeight: measurements.header,
        firstRowHeight: measurements.firstRow,
        contentHeight: measurements.content,
        complete:
          (measurements.complete || measurements.content === 0) && !hasMore,
        windowHeight,
        topInset,
        bottomInset,
        fallbackHeight,
      }),
    [
      measurements,
      windowHeight,
      topInset,
      bottomInset,
      fallbackHeight,
      hasMore,
    ],
  );
  const [height] = useState(() => new Animated.Value(bounds.compact));
  const [restingHeight, setRestingHeight] = useState(bounds.compact);
  const preferred = useRef<number | null>(null);
  const suppressPress = useRef(false);
  const activeDrag = useRef<{
    start: number;
    keyboard: boolean;
    dismissedKeyboard: boolean;
    limits: SheetHeights;
    /** How far the finger has pulled the sheet below its minimum height. */
    pulled: number;
  } | null>(null);
  const current = useRef({ options, bounds });
  const [swipe] = useState(() => createSwipeSpeed());
  const wasLifted = useRef(options.keyboardVisible);
  /** Whether the keyboard went down since the sheet last settled. */
  const dropped = useRef(false);
  useLayoutEffect(() => {
    current.current = { options, bounds };
  });

  const settle = useCallback(
    (preference: number | null, animate: boolean) => {
      const { options: latest, bounds: limits } = current.current;
      preferred.current = preference;
      height.stopAnimation();
      const target = latest.keyboardVisible
        ? limits.expanded
        : daySheetRelease(preference ?? limits.compact, 0, limits);
      if (!animate || latest.reduceMotion) height.setValue(target);
      else
        Animated.timing(height, {
          toValue: target,
          duration: 250,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }).start();
      setRestingHeight(target);
    },
    [height],
  );
  useEffect(
    () => () => {
      activeDrag.current = null;
      height.stopAnimation();
    },
    [height],
  );
  useLayoutEffect(() => {
    const drag = activeDrag.current;
    // Content can remeasure while the viewport moves. Keep finger ownership
    // until release; a real space/keyboard change safely interrupts it.
    if (
      drag &&
      options.visible &&
      drag.limits.maximum === bounds.maximum &&
      drag.keyboard === options.keyboardVisible
    )
      return;
    // On iOS a Reanimated spacer under the sheet lifts it with the keyboard on
    // the UI thread, and the sheet's size view shrinks to fit the space left
    // above it on every frame. Elsewhere the window shrinks for the keyboard
    // and the size view with it. So the keyboard alone never resizes the sheet.
    const dropping = wasLifted.current && !options.keyboardVisible;
    wasLifted.current = options.keyboardVisible;
    if (!drag && options.visible && options.keyboardVisible) return;
    // As the keyboard starts down, the bounds still fit the space above it,
    // and settling to them shrank the sheet in one frame. The height it kept
    // under the keyboard is still its resting height, so it rides the drop
    // as it is and settles once the freed space is measured.
    if (!drag && options.visible && dropping) {
      dropped.current = true;
      return;
    }
    // A height change the freed space brings eases in beside the falling
    // keyboard instead of jumping.
    const afterDrop = dropped.current && !drag && options.visible;
    dropped.current = false;
    activeDrag.current = null;
    if (!options.visible) preferred.current = null;
    settle(preferred.current, afterDrop);
  }, [
    bounds.minimum,
    bounds.compact,
    bounds.expanded,
    bounds.maximum,
    options.visible,
    options.keyboardVisible,
    options.reduceMotion,
    settle,
  ]);

  const preparePress = useCallback(() => {
    suppressPress.current = false;
  }, []);
  const toggle = useCallback(() => {
    if (suppressPress.current) {
      suppressPress.current = false;
      return;
    }
    const limits = current.current.bounds;
    const shouldExpand =
      (preferred.current ?? limits.compact) < limits.expanded - 1;
    if (limits.expanded - limits.minimum > 1)
      settle(shouldExpand ? limits.expanded : limits.minimum, true);
  }, [settle]);
  const expand = useCallback(
    () => settle(current.current.bounds.expanded, true),
    [settle],
  );
  const collapse = useCallback(() => {
    if (current.current.options.keyboardVisible) Keyboard.dismiss();
    else settle(current.current.bounds.minimum, true);
  }, [settle]);
  /** Returns a sheet pulled below its minimum to where it rests. */
  const slideBack = useCallback(() => {
    const { offset, isClosing, reduceMotion } = current.current.options;
    if (isClosing()) return;
    if (reduceMotion) {
      offset.setValue(0);
      return;
    }
    Animated.timing(offset, {
      toValue: 0,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, []);
  const beginDrag = useCallback(() => {
    suppressPress.current = true;
    // A closing sheet ignores the finger, so its slide away always finishes.
    if (current.current.options.isClosing()) return;
    swipe.reset();
    swipe.track(0);
    height.stopAnimation((value) => {
      activeDrag.current = {
        start: value,
        keyboard: current.current.options.keyboardVisible,
        dismissedKeyboard: false,
        limits: current.current.bounds,
        pulled: 0,
      };
    });
  }, [height, swipe]);
  const moveDrag = useCallback(
    (dy: number) => {
      const drag = activeDrag.current;
      if (!drag) return;
      swipe.track(dy);
      if (drag.keyboard) {
        if (dy > 6 && !drag.dismissedKeyboard) {
          drag.dismissedKeyboard = true;
          Keyboard.dismiss();
        }
        return;
      }
      height.setValue(daySheetDragHeight(drag.start, dy, drag.limits));
      const pulled = Math.max(0, drag.limits.minimum - (drag.start - dy));
      // Leave the slide alone until the finger reaches below the minimum, so
      // a resize never interrupts the sheet's entrance.
      if (pulled > 0 || drag.pulled > 0)
        current.current.options.offset.setValue(pulled);
      drag.pulled = pulled;
    },
    [height, swipe],
  );
  const releaseDrag = useCallback(
    (dy: number) => {
      const drag = activeDrag.current;
      activeDrag.current = null;
      if (!drag) return;
      if (drag.keyboard) {
        settle(preferred.current, true);
        return;
      }
      swipe.track(dy);
      const speed = swipe.speed();
      const pulled = Math.max(0, drag.limits.minimum - (drag.start - dy));
      const closes = isFastSwipe(dy, speed) || daySheetPullCloses(pulled);
      if (closes) {
        current.current.options.close({ from: pulled, speed });
        // The sheet leaves at the height the finger left it, so the swipe and
        // the slide away read as one motion. On the owner's phone the height
        // settled first, and the close looked like a second motion
        // (2026-12-02).
        if (current.current.options.isClosing()) return;
      }
      // The owner may refuse, as while a reflection saves, or close later.
      settle(daySheetRelease(drag.start, dy, current.current.bounds), true);
      if (closes || pulled > 0 || drag.pulled > 0) slideBack();
    },
    [settle, slideBack, swipe],
  );
  const cancelDrag = useCallback(() => {
    const drag = activeDrag.current;
    activeDrag.current = null;
    settle(preferred.current, true);
    if (drag && drag.pulled > 0) slideBack();
  }, [settle, slideBack]);

  const [responders, setResponders] = useState<{
    handle: ReturnType<typeof PanResponder.create>;
    header: ReturnType<typeof PanResponder.create>;
  } | null>(null);
  const handleAttached = useRef(false);
  const attachHandle = useCallback(
    (handle: ViewInstance | null) => {
      if (!handle) {
        handleAttached.current = false;
        activeDrag.current = null;
        return;
      }
      if (handleAttached.current) return;
      handleAttached.current = true;
      const vertical = (gesture: PanResponderGestureState) =>
        Math.abs(gesture.dy) > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx);
      const dragging = {
        onMoveShouldSetPanResponder: (
          _event: GestureResponderEvent,
          gesture: PanResponderGestureState,
        ) => vertical(gesture),
        onMoveShouldSetPanResponderCapture: (
          _event: GestureResponderEvent,
          gesture: PanResponderGestureState,
        ) => vertical(gesture),
        onPanResponderGrant: beginDrag,
        onPanResponderMove: (
          _event: GestureResponderEvent,
          gesture: PanResponderGestureState,
        ) => {
          if (Math.abs(gesture.dy) > Math.abs(gesture.dx)) moveDrag(gesture.dy);
        },
        onPanResponderTerminate: cancelDrag,
        onPanResponderTerminationRequest: () => true,
      };
      const release = (gesture: PanResponderGestureState) => {
        if (Math.abs(gesture.dy) > Math.abs(gesture.dx))
          releaseDrag(gesture.dy);
        else cancelDrag();
      };
      setResponders({
        // The day header under the top bar moves the sheet like the bar. It
        // claims the touch as it lands, because a phone can hand an unclaimed
        // touch elsewhere before it moves. A tap there changes nothing.
        header: PanResponder.create({
          ...dragging,
          onStartShouldSetPanResponder: () => true,
          onPanResponderRelease: (_event, gesture) => release(gesture),
        }),
        // The top bar also takes taps, which expand or shrink the sheet.
        handle: PanResponder.create({
          ...dragging,
          onStartShouldSetPanResponder: () => true,
          onPanResponderRelease: (_event, gesture) => {
            if (Math.abs(gesture.dy) <= 6 && Math.abs(gesture.dx) <= 6) {
              preparePress();
              releaseDrag(0);
              if (!current.current.options.isClosing()) toggle();
            } else release(gesture);
          },
        }),
      });
    },
    [beginDrag, moveDrag, releaseDrag, cancelDrag, preparePress, toggle],
  );

  /** Records a measurement that changed. */
  const measure = useCallback((change: Partial<Measurements>) => {
    const before = measured.current;
    const next = { ...before, ...change };
    if (
      next.available === before.available &&
      next.header === before.header &&
      next.firstRow === before.firstRow &&
      next.content === before.content &&
      next.complete === before.complete
    )
      return;
    measured.current = next;
    setMeasurements(next);
  }, []);
  const onAvailableLayout = useCallback(
    ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
      measure({ available: layout.height }),
    [measure],
  );
  const onHeaderLayout = useCallback(
    ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
      measure({ header: layout.height }),
    [measure],
  );
  const onContentLayout = useCallback(
    (content: number, complete: boolean) => measure({ content, complete }),
    [measure],
  );
  const onFirstRowHeightChange = useCallback(
    (firstRow: number) => measure({ firstRow }),
    [measure],
  );
  return {
    height,
    expanded: restingHeight >= bounds.expanded - 1,
    canExpand: bounds.expanded - bounds.minimum > 1,
    attachHandle,
    panHandlers: responders?.handle.panHandlers ?? {},
    headerPanHandlers: responders?.header.panHandlers ?? {},
    preparePress,
    toggle,
    expand,
    collapse,
    beginDrag,
    moveDrag,
    releaseDrag,
    cancelDrag,
    onAvailableLayout,
    onHeaderLayout,
    onContentLayout,
    onFirstRowHeightChange,
  };
}
