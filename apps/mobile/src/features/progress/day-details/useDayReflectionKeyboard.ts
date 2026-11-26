import {
  createContext,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  Dimensions,
  Keyboard,
  type LayoutChangeEvent,
  Platform,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import {
  Easing,
  type EasingFunction,
  type EasingFunctionFactory,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

export const DayReflectionViewport = createContext(0);
const edgeGap = 12;
// iOS lifts the day sheet above the keyboard on the UI thread, through a
// Reanimated value that a spacer under the sheet follows. A layout animation
// did this before, and any React commit that landed during the keyboard's
// drop ended it, so the sheet fell in one frame.
export const liftsSheet = Platform.OS === 'ios';
type Motion = {
  duration: number;
  easing: EasingFunction | EasingFunctionFactory;
};
// Over 440ms, 1 - 2^(-10t) cos(πt/2) follows the iOS keyboard up, which a
// phone recording showed 58% up after 55ms, 82% after 105ms and 99% after
// 255ms.
const keyboardRise: Motion = {
  duration: 440,
  easing: (t: number) => {
    'worklet';
    return 1 - Math.pow(2, -10 * t) * Math.cos((Math.PI * t) / 2);
  },
};
// The keyboard hides from rest: a phone recording showed it 13% down after
// 33ms, 55% after 83ms, 83% after 133ms and home after about 217ms. This
// curve over 230ms stays within 1% of it on every frame.
const keyboardDrop: Motion = {
  duration: 230,
  easing: Easing.bezier(0.25, 0.05, 0.3, 0.95),
};

/** Reveal the entire active form, including its actions, after native layout settles. */
export function useDayReflectionKeyboard(
  editingId: string | null | undefined,
  reduceMotion: boolean,
) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const editorRef = useRef<ViewInstance>(null);
  const scrollY = useRef(0);
  const revision = useRef(0);
  const activeId = useRef(editingId);
  const frame = useRef<number | null>(null);
  const pending = useRef(false);
  const reduced = useRef(reduceMotion);
  const [viewportHeight, setViewportHeight] = useState(0);
  const viewportNow = useRef(0);
  const [keyboardVisible, setKeyboardVisible] = useState(
    () => Keyboard.isVisible?.() ?? false,
  );
  /** How far the keyboard reaches up the window, which the sheet rises by. */
  const [keyboardInset, setKeyboardInset] = useState(0);
  const insetNow = useRef(0);
  /** The same inset, moving with the keyboard on the UI thread. */
  const keyboardLift = useSharedValue(0);
  /** Where an opening keyboard's top lands, from its will-show event. */
  const keyboardTop = useRef<number | null>(null);
  /** How much the sheet gives up to fit above a keyboard of a given height. */
  const predictShrinkRef = useRef<((keyboardInset: number) => number) | null>(
    null,
  );
  const cancelReveal = useCallback(() => {
    pending.current = false;
    revision.current += 1;
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
  }, []);
  const attachScrollView = useCallback(
    (scroll: ScrollViewInstance | null) => {
      cancelReveal();
      scrollRef.current = scroll;
      scrollY.current = 0;
      viewportNow.current = 0;
      setViewportHeight(0);
    },
    [cancelReveal],
  );

  useLayoutEffect(() => {
    reduced.current = reduceMotion;
  }, [reduceMotion]);

  useLayoutEffect(() => {
    activeId.current = editingId;
    cancelReveal();
    return () => {
      activeId.current = null;
      cancelReveal();
    };
  }, [cancelReveal, editingId]);

  const measureEditor = useCallback(() => {
    const scroll = scrollRef.current;
    const editor = editorRef.current;
    if (!pending.current || !activeId.current || !scroll || !editor) return;
    const measuredRevision = revision.current;
    const current = () =>
      pending.current &&
      revision.current === measuredRevision &&
      scrollRef.current === scroll &&
      editorRef.current === editor;
    scroll.measureInWindow((_x, top, _width, height) => {
      if (!current()) return;
      if (height <= 0) {
        pending.current = false;
        return;
      }
      editor.measureInWindow(
        (_editorX, editorTop, _editorWidth, editorHeight) => {
          if (!current()) return;
          // Once a fresh measurement finishes, ordinary manual/programmatic
          // scrolling must not start another reveal request.
          pending.current = false;
          if (editorHeight <= 0) return;
          const keyboardY =
            keyboardTop.current ?? Keyboard.metrics?.()?.screenY ?? Infinity;
          const predictShrink = predictShrinkRef.current;
          // At will-show the keyboard's layout animation may not have started,
          // so the list still reaches under the keyboard. Measure against the
          // list's final size, so it scrolls together with the keyboard instead
          // of once the keyboard has settled.
          const bottom =
            top + height <= keyboardY + 1
              ? top + height
              : keyboardTop.current !== null && predictShrink
                ? top +
                  height -
                  predictShrink(Dimensions.get('window').height - keyboardY)
                : keyboardY;
          const editorBottom = editorTop + editorHeight;
          // Scroll only when the list's edge or the keyboard hides part of
          // the form. A form already in view stays put, even within the edge
          // gap: nudging it after the keyboard settled read as a second move.
          if (editorTop >= top - 0.5 && editorBottom <= bottom + 0.5) return;
          // If unusually large text cannot fit, start at the field and retain
          // normal manual scrolling. Never jump to the end of the entire day.
          const delta =
            editorTop < top || editorHeight > bottom - top - edgeGap * 2
              ? editorTop - (top + edgeGap)
              : editorBottom - (bottom - edgeGap);
          if (Math.abs(delta) > 0.5)
            scroll.scrollTo({
              y: Math.max(0, scrollY.current + delta),
              animated: !reduced.current,
            });
        },
      );
    });
  }, []);
  const queueMeasurement = useCallback(() => {
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      measureEditor();
    });
  }, [measureEditor]);
  const revealEditor = useCallback(() => {
    if (!activeId.current || !scrollRef.current || !editorRef.current) return;
    pending.current = true;
    revision.current += 1;
    // Focus, keyboard and layout notifications can share one post-layout pass.
    queueMeasurement();
  }, [queueMeasurement]);
  const onScrollOffsetChange = useCallback(
    (y: number) => {
      if (scrollY.current === y) return;
      scrollY.current = y;
      if (!pending.current) return;
      // Browser focus and scroll-range clamps can move content between native
      // measurements. Retry only the already-owned reveal with fresh geometry.
      revision.current += 1;
      queueMeasurement();
    },
    [queueMeasurement],
  );

  useEffect(() => {
    const lift = (inset: number, motion: Motion | null) => {
      if (!liftsSheet || inset === insetNow.current) return;
      insetNow.current = inset;
      keyboardLift.set(motion ? withTiming(inset, motion) : inset);
      setKeyboardInset(inset);
    };
    const willShow = Keyboard.addListener('keyboardWillShow', (event) => {
      // Only an opening keyboard: the sheet's measured space still leaves it out.
      if (!Keyboard.isVisible?.())
        keyboardTop.current = event.endCoordinates.screenY;
      const screenY = event.endCoordinates.screenY;
      lift(
        screenY > 0
          ? Math.max(0, Dimensions.get('window').height - screenY)
          : 0,
        event.duration ? keyboardRise : null,
      );
      setKeyboardVisible(true);
      revealEditor();
    });
    const didShow = Keyboard.addListener('keyboardDidShow', () => {
      keyboardTop.current = null;
      setKeyboardVisible(true);
      revealEditor();
    });
    const changed = Keyboard.addListener(
      'keyboardDidChangeFrame',
      revealEditor,
    );
    const willHide = Keyboard.addListener('keyboardWillHide', (event) => {
      keyboardTop.current = null;
      // The sheet follows the keyboard down. Reduce Motion drops it at once.
      lift(0, event?.duration && !reduced.current ? keyboardDrop : null);
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      keyboardTop.current = null;
      setKeyboardVisible(false);
    });
    return () => {
      willShow.remove();
      willHide.remove();
      didShow.remove();
      changed.remove();
      hidden.remove();
    };
  }, [keyboardLift, revealEditor]);

  return {
    scrollRef,
    attachScrollView,
    editorRef,
    viewportHeight,
    predictShrinkRef,
    keyboardVisible: !!editingId && keyboardVisible,
    /**
     * Whether the sheet sits on the keyboard. On iOS this holds from the
     * keyboard's will-show to its will-hide, so closing the editor first
     * changes nothing until the keyboard starts down.
     */
    sheetLifted: liftsSheet
      ? keyboardInset > 0
      : !!editingId && keyboardVisible,
    keyboardInset,
    keyboardLift,
    revealEditor,
    cancelReveal,
    onViewportLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
      if (layout.height !== viewportNow.current) {
        viewportNow.current = layout.height;
        setViewportHeight(layout.height);
      }
      revealEditor();
    },
    onScrollOffsetChange,
  };
}
