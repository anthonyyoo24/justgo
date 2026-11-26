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
  type LayoutChangeEvent,
  type ViewInstance,
} from 'react-native';
import {
  daySheetDragHeight,
  daySheetHeights,
  daySheetRelease,
  type SheetHeights,
} from './day-sheet-geometry';

type Options = {
  visible: boolean;
  windowHeight: number;
  topInset: number;
  bottomInset: number;
  keyboardVisible: boolean;
  /** How far the iOS keyboard reaches up from the window's bottom. */
  keyboardInset?: number;
  /** The keyboard event's animation length; 0 applies a change at once. */
  keyboardDuration?: number;
  fallbackHeight: number;
  hasMore: boolean;
  reduceMotion: boolean;
};

// An approximation of the iOS keyboard's own curve, so the sheet's lift and the
// keyboard arrive together.
export const keyboardEasing = Easing.bezier(0.38, 0.7, 0.125, 1);

/**
 * Over the keyboard the sheet reaches its expanded top by lifting, a native
 * motion, and grows only where lifting alone falls short. A height change
 * runs on the JS thread and stepped or snapped there. The keyboard covers
 * whatever of the list's bottom the lift leaves under it.
 */
function keyboardRest(
  resting: number,
  inset: number,
  keyboardVisible: boolean,
  limits: SheetHeights,
  bottomInset: number,
) {
  const target = keyboardVisible
    ? Math.max(resting, Math.min(limits.expanded, limits.maximum - inset))
    : resting;
  const raise = Math.min(inset, Math.max(0, limits.maximum - target));
  return { target, raise, cover: Math.max(0, inset - raise - bottomInset) };
}

/** Bounded handle resizing; closing remains exclusively with the sheet owner. */
export function useDaySheetDrag(options: Options) {
  const { windowHeight, topInset, bottomInset, fallbackHeight, hasMore } =
    options;
  const [measurements, setMeasurements] = useState({
    available: 0,
    header: 0,
    firstRow: 0,
    content: 0,
    complete: false,
  });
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
  // The sheet rises with the keyboard as far as the space above it allows, and
  // the keyboard covers the rest of its bottom. Its height never shrinks for
  // the keyboard, so the lift and the keyboard share one native motion.
  const [lift] = useState(() => new Animated.Value(0));
  const [listInset, setListInset] = useState(0);
  const preferred = useRef<number | null>(null);
  const keyboardMotionEnd = useRef(0);
  const liftTarget = useRef(0);
  const suppressPress = useRef(false);
  const activeDrag = useRef<{
    start: number;
    keyboard: boolean;
    dismissedKeyboard: boolean;
    limits: SheetHeights;
  } | null>(null);
  const current = useRef({ options, bounds });
  useLayoutEffect(() => {
    current.current = { options, bounds };
  });

  const settle = useCallback(
    (
      preference: number | null,
      animate: boolean,
      keyboardDuration?: number,
    ) => {
      const { options: latest, bounds: limits } = current.current;
      preferred.current = preference;
      height.stopAnimation();
      const resting = daySheetRelease(preference ?? limits.compact, 0, limits);
      const { target, raise, cover } = keyboardRest(
        resting,
        latest.keyboardInset ?? 0,
        latest.keyboardVisible,
        limits,
        latest.bottomInset,
      );
      setRestingHeight(target);
      setListInset(cover);
      // A remeasure during the keyboard's motion retargets it instead of
      // snapping the sheet to its end.
      const now = Date.now();
      if (keyboardDuration !== undefined)
        keyboardMotionEnd.current = now + keyboardDuration;
      const keyboardRemaining =
        keyboardDuration ?? Math.max(0, keyboardMotionEnd.current - now);
      const followsKeyboard = keyboardRemaining > 0 && !animate;
      const duration = followsKeyboard ? keyboardRemaining : animate ? 250 : 0;
      const liftMoves = liftTarget.current !== -raise;
      liftTarget.current = -raise;
      if (duration <= 0 || latest.reduceMotion) {
        height.setValue(target);
        if (liftMoves) lift.setValue(-raise);
        return;
      }
      const easing = followsKeyboard
        ? keyboardEasing
        : Easing.out(Easing.cubic);
      Animated.timing(height, {
        toValue: target,
        duration,
        easing,
        useNativeDriver: false,
      }).start();
      if (liftMoves)
        Animated.timing(lift, {
          toValue: -raise,
          duration,
          easing,
          useNativeDriver: Platform.OS !== 'web',
        }).start();
    },
    [height, lift],
  );
  useEffect(
    () => () => {
      activeDrag.current = null;
      height.stopAnimation();
      lift.stopAnimation();
    },
    [height, lift],
  );
  const shownHeight = useRef(bounds.compact);
  useEffect(() => {
    const listener = height.addListener(({ value }) => {
      shownHeight.current = value;
    });
    return () => height.removeListener(listener);
  }, [height]);
  /**
   * How much of the list's bottom, as measured now, a keyboard reaching this
   * far up will cover once the sheet settles over it. The keyboard's first
   * event tells its final place before the sheet has moved, so a reveal can
   * scroll together with the lift instead of after it.
   */
  const coverFor = useCallback((inset: number) => {
    const { options: latest, bounds: limits } = current.current;
    const resting = daySheetRelease(
      preferred.current ?? limits.compact,
      0,
      limits,
    );
    const { target, cover } = keyboardRest(
      resting,
      inset,
      inset > 0,
      limits,
      latest.bottomInset,
    );
    // A sheet that grows over the keyboard shows that much more of the list.
    return cover - (target - shownHeight.current);
  }, []);
  const keyboard = useRef({
    visible: options.keyboardVisible,
    inset: options.keyboardInset ?? 0,
  });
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
    activeDrag.current = null;
    if (!options.visible) preferred.current = null;
    const inset = options.keyboardInset ?? 0;
    // Move with the keyboard's own timing; layout and content changes stay
    // immediate so the sheet never trails its measurements.
    const keyboardMoved =
      keyboard.current.visible !== options.keyboardVisible ||
      keyboard.current.inset !== inset;
    keyboard.current = { visible: options.keyboardVisible, inset };
    settle(
      preferred.current,
      false,
      keyboardMoved ? (options.keyboardDuration ?? 0) : undefined,
    );
  }, [
    bounds.minimum,
    bounds.compact,
    bounds.expanded,
    bounds.maximum,
    options.visible,
    options.keyboardVisible,
    options.keyboardInset,
    options.keyboardDuration,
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
  const beginDrag = useCallback(() => {
    suppressPress.current = true;
    height.stopAnimation((value) => {
      activeDrag.current = {
        start: value,
        keyboard: current.current.options.keyboardVisible,
        dismissedKeyboard: false,
        limits: current.current.bounds,
      };
    });
  }, [height]);
  const moveDrag = useCallback(
    (dy: number) => {
      const drag = activeDrag.current;
      if (!drag) return;
      if (drag.keyboard) {
        if (dy > 6 && !drag.dismissedKeyboard) {
          drag.dismissedKeyboard = true;
          Keyboard.dismiss();
        }
        return;
      }
      height.setValue(daySheetDragHeight(drag.start, dy, drag.limits));
    },
    [height],
  );
  const releaseDrag = useCallback(
    (dy: number) => {
      const drag = activeDrag.current;
      activeDrag.current = null;
      if (!drag) return;
      settle(
        drag.keyboard
          ? preferred.current
          : daySheetRelease(drag.start, dy, current.current.bounds),
        true,
      );
    },
    [settle],
  );
  const cancelDrag = useCallback(() => {
    activeDrag.current = null;
    settle(preferred.current, true);
  }, [settle]);

  const [responder, setResponder] = useState<ReturnType<
    typeof PanResponder.create
  > | null>(null);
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
      setResponder(
        PanResponder.create({
          onStartShouldSetPanResponder: () => true,
          onMoveShouldSetPanResponder: (_event, gesture) =>
            Math.abs(gesture.dy) > 6 &&
            Math.abs(gesture.dy) > Math.abs(gesture.dx),
          onMoveShouldSetPanResponderCapture: (_event, gesture) =>
            Math.abs(gesture.dy) > 6 &&
            Math.abs(gesture.dy) > Math.abs(gesture.dx),
          onPanResponderGrant: beginDrag,
          onPanResponderMove: (_event, gesture) => {
            if (Math.abs(gesture.dy) > Math.abs(gesture.dx))
              moveDrag(gesture.dy);
          },
          onPanResponderRelease: (_event, gesture) => {
            if (Math.abs(gesture.dy) <= 6 && Math.abs(gesture.dx) <= 6) {
              preparePress();
              releaseDrag(0);
              toggle();
            } else if (Math.abs(gesture.dy) > Math.abs(gesture.dx))
              releaseDrag(gesture.dy);
            else cancelDrag();
          },
          onPanResponderTerminate: cancelDrag,
          onPanResponderTerminationRequest: () => true,
        }),
      );
    },
    [beginDrag, moveDrag, releaseDrag, cancelDrag, preparePress, toggle],
  );

  const onAvailableLayout = useCallback(
    ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
      setMeasurements((value) =>
        value.available === layout.height
          ? value
          : { ...value, available: layout.height },
      );
    },
    [],
  );
  const onHeaderLayout = useCallback(
    ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
      setMeasurements((value) =>
        value.header === layout.height
          ? value
          : { ...value, header: layout.height },
      );
    },
    [],
  );
  const onContentLayout = useCallback((content: number, complete: boolean) => {
    setMeasurements((value) =>
      value.content === content && value.complete === complete
        ? value
        : { ...value, content, complete },
    );
  }, []);
  const onFirstRowHeightChange = useCallback((firstRow: number) => {
    setMeasurements((value) =>
      value.firstRow === firstRow ? value : { ...value, firstRow },
    );
  }, []);
  return {
    height,
    lift,
    listInset,
    coverFor,
    expanded: restingHeight >= bounds.expanded - 1,
    canExpand: bounds.expanded - bounds.minimum > 1,
    attachHandle,
    panHandlers: responder?.panHandlers ?? {},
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
