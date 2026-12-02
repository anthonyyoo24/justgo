import {
  createContext,
  type RefObject,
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
/**
 * Where the writing starts inside the open form, below the feeling row. A form
 * too tall for the list reveals from here, so the faces scroll off before
 * Save and Cancel do.
 */
export const DayReflectionWritingStart =
  createContext<RefObject<ViewInstance | null> | null>(null);
// iOS lifts the day sheet above the keyboard on the UI thread, through a
// Reanimated value that a spacer under the sheet follows. A layout animation
// did this before, and any React commit that landed during the keyboard's
// drop ended it, so the sheet fell in one frame.
export const liftsSheet = Platform.OS === 'ios';
const edgeGap = 12;
/** The gap the sheet keeps below its space's top, `sheetSpace` in DaySheet. */
const sheetTopGap = 12;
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
 * the list scrolls only as the keyboard starts up, by what the rising sheet
 * cannot show: a tall sheet stops below the status bar and its list shrinks
 * from the bottom, which hid Save and Cancel once the feeling row made the
 * form taller (Anthony, 2026-12-02). A scroll after the keyboard settled read
 * as a second, late move, so it runs then only if that first scroll fell
 * short. Elsewhere the window shrinks for the keyboard, so the list scrolls
 * the whole open form, actions included, back into view after layout settles.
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
  const writingRef = useRef<ViewInstance>(null);
  /** The space the sheet rests in and the sheet's header, its top edge. */
  const spaceRef = useRef<ViewInstance>(null);
  const sheetTopRef = useRef<ViewInstance>(null);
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

  /**
   * Scrolls the open form into the list's visible height. With `keyboardTop`,
   * that height is the one the list will have once the sheet rests on a
   * keyboard whose top edge is there.
   */
  const measureEditor = useCallback((keyboardTop?: number) => {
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
      const reveal = (visible: number) =>
        editor.measureLayout(
          content,
          (_editorX, editorY, _editorWidth, editorHeight) => {
            if (!current()) return;
            const settle = (showsTop: number) => {
              // Once a fresh measurement finishes, ordinary manual and
              // programmatic scrolling must not start another reveal request.
              pending.current = false;
              // The offset that shows the form's bottom with a gap below it.
              const showsBottom = editorY + editorHeight - (visible - edgeGap);
              // Move as little as keeps both ends in view. When they cannot
              // both fit, keep the top: never jump to the end of the day.
              const target = Math.min(
                showsTop,
                Math.max(showsBottom, scrollY.current),
              );
              if (Math.abs(target - scrollY.current) > 0.5)
                scroll.scrollTo({
                  y: Math.max(0, target),
                  animated: !reduced.current,
                });
            };
            if (editorHeight <= 0) {
              pending.current = false;
              return;
            }
            const writing = writingRef.current;
            // A form that fits shows whole. A taller one lets the feeling row
            // scroll off and keeps the writing, Save and Cancel (#716).
            if (editorHeight <= visible - edgeGap * 2 || !writing) {
              settle(editorY - edgeGap);
              return;
            }
            writing.measureLayout(
              content,
              (_writingX, writingY) => {
                if (current()) settle(writingY - edgeGap);
              },
              () => {
                if (current()) settle(editorY - edgeGap);
              },
            );
          },
          () => {
            if (current()) pending.current = false;
          },
        );
      const space = spaceRef.current;
      const sheetTop = sheetTopRef.current;
      if (keyboardTop === undefined || !space || !sheetTop) {
        reveal(
          Math.min(top + height, Keyboard.metrics?.()?.screenY ?? Infinity) -
            top,
        );
        return;
      }
      // The list's bottom rises to the keyboard's top. The sheet rises whole
      // until its top meets the gap below the space's top, and from there
      // the list shrinks instead.
      space.measureInWindow((_spaceX, spaceY) =>
        sheetTop.measureInWindow((_sheetX, sheetY) => {
          if (!current()) return;
          reveal(
            Math.min(
              height,
              keyboardTop - (spaceY + sheetTopGap) - (top - sheetY),
            ),
          );
        }),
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
  /** iOS: reveal the open form for a keyboard that is coming up or is up. */
  const liftReveal = useCallback(
    (keyboardTop?: number) => {
      if (!activeId.current || !scrollRef.current || !editorRef.current) return;
      cancelReveal();
      pending.current = true;
      measureEditor(keyboardTop);
    },
    [cancelReveal, measureEditor],
  );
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
      // Scroll with the rise, not after it, so the form arrives whole.
      if (liftsSheet && screenY > 0) liftReveal(screenY);
    });
    const didShow = Keyboard.addListener('keyboardDidShow', () => {
      setKeyboardVisible(true);
      // Only a first scroll that fell short moves the list again here.
      if (liftsSheet) liftReveal();
      else revealEditor();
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
  }, [keyboardLift, liftReveal, revealEditor]);

  return {
    scrollRef,
    attachScrollView,
    editorRef,
    writingRef,
    spaceRef,
    sheetTopRef,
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
