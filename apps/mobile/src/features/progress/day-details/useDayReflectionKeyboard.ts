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
// iOS lifts the day sheet above the keyboard on the UI thread, through a
// Reanimated value that a spacer under the sheet follows. A layout animation
// did this before, and any React commit that landed during the keyboard's
// drop ended it, so the sheet fell in one frame.
export const liftsSheet = Platform.OS === 'ios';
const edgeGap = 12;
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

/**
 * Lifts the day sheet with the keyboard and reports the list's height. On iOS
 * the list never scrolls on its own when the keyboard comes up: the sheet
 * rising with the keyboard keeps an open form where it was, and a scroll after
 * the keyboard settled read as a second, late move. Elsewhere the window
 * shrinks for the keyboard, so the list scrolls the whole open form, actions
 * included, back into view after layout settles.
 */
export function useDayReflectionKeyboard(
  editingId: string | null | undefined,
  reduceMotion: boolean,
) {
  const reduced = useRef(reduceMotion);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [keyboardVisible, setKeyboardVisible] = useState(
    () => Keyboard.isVisible?.() ?? false,
  );
  /** How far the keyboard reaches up the window, which the sheet rises by. */
  const [keyboardInset, setKeyboardInset] = useState(0);
  const insetNow = useRef(0);
  /** The same inset, moving with the keyboard on the UI thread. */
  const keyboardLift = useSharedValue(0);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const editorRef = useRef<ViewInstance>(null);
  const scrollY = useRef(0);
  const revision = useRef(0);
  const activeId = useRef(editingId);
  const frame = useRef<number | null>(null);
  const pending = useRef(false);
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
    const content = scroll?.getInnerViewRef();
    if (!pending.current || !activeId.current || !scroll || !editor || !content)
      return;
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
      // Measure the form inside the list's content, so the scroll target
      // never adds to the reported offset, which a browser delivers late.
      editor.measureLayout(
        content,
        (_editorX, editorY, _editorWidth, editorHeight) => {
          if (!current()) return;
          // Once a fresh measurement finishes, ordinary manual/programmatic
          // scrolling must not start another reveal request.
          pending.current = false;
          if (editorHeight <= 0) return;
          const visible =
            Math.min(top + height, Keyboard.metrics?.()?.screenY ?? Infinity) -
            top;
          // The offsets that show the whole form with a gap at each edge.
          const showsBottom = editorY + editorHeight - (visible - edgeGap);
          const showsTop = editorY - edgeGap;
          // If unusually large text cannot fit, start at the field and retain
          // normal manual scrolling. Never jump to the end of the entire day.
          const target =
            editorHeight > visible - edgeGap * 2
              ? showsTop
              : Math.min(showsTop, Math.max(showsBottom, scrollY.current));
          if (Math.abs(target - scrollY.current) > 0.5)
            scroll.scrollTo({
              y: Math.max(0, target),
              animated: !reduced.current,
            });
        },
        () => {
          if (current()) pending.current = false;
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
  /** Reveal the entire open form, including its actions, after layout settles. */
  const revealEditor = useCallback(() => {
    if (
      liftsSheet ||
      !activeId.current ||
      !scrollRef.current ||
      !editorRef.current
    )
      return;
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
      const screenY = event.endCoordinates.screenY;
      lift(
        screenY > 0
          ? Math.max(0, Dimensions.get('window').height - screenY)
          : 0,
        event.duration && !reduced.current ? keyboardRise : null,
      );
      setKeyboardVisible(true);
    });
    const didShow = Keyboard.addListener('keyboardDidShow', () => {
      setKeyboardVisible(true);
      revealEditor();
    });
    const willHide = Keyboard.addListener('keyboardWillHide', (event) => {
      // The sheet follows the keyboard down. Reduce Motion drops it at once.
      lift(0, event?.duration && !reduced.current ? keyboardDrop : null);
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () =>
      setKeyboardVisible(false),
    );
    return () => {
      willShow.remove();
      willHide.remove();
      didShow.remove();
      hidden.remove();
    };
  }, [keyboardLift, revealEditor]);

  return {
    scrollRef,
    attachScrollView,
    editorRef,
    revealEditor,
    cancelReveal,
    onScrollOffsetChange,
    viewportHeight,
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
    onViewportLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
      setViewportHeight(layout.height);
      revealEditor();
    },
  };
}
