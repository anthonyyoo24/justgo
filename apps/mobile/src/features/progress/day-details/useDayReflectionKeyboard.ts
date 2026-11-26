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
  LayoutAnimation,
  type LayoutAnimationConfig,
  type LayoutChangeEvent,
  Platform,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';

export const DayReflectionViewport = createContext(0);
const edgeGap = 12;
// iOS lifts the day sheet above the keyboard the way KeyboardAvoidingView
// does, with padding in one layout animation, but on the keyboard's own curve.
// React Native's new architecture plays the "keyboard" curve that
// KeyboardAvoidingView asks for as linear, so the sheet trailed the keyboard.
// Its "spring" at damping 4 is 1 - 2^(-10t) cos(πt/2), an ease-out with no
// overshoot. Over 440ms it follows the iOS keyboard, which a phone recording
// showed 58% up after 55ms, 82% after 105ms and 99% after 255ms.
const liftsSheet = Platform.OS === 'ios';
const keyboardLift = {
  duration: 440,
  update: { type: LayoutAnimation.Types.spring, springDamping: 4 },
};
// The keyboard hides from rest: a phone recording showed it 13% down after
// 33ms, 55% after 83ms, 83% after 133ms and home after about 217ms. An
// ease-out over 200ms stays within 5% of it on every frame.
const dropDuration = 200;
const keyboardDrop = (duration: number): LayoutAnimationConfig => ({
  duration,
  update: { type: LayoutAnimation.Types.easeOut },
});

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
  /** When the sheet's drop back down with the hiding keyboard ends. */
  const dropEnds = useRef(0);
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
          const overflow = editorTop + editorHeight - (bottom - edgeGap);
          const above = editorTop - (top + edgeGap);
          // If unusually large text cannot fit, start at the field and retain
          // normal manual scrolling. Never jump to the end of the entire day.
          const delta =
            above < 0 || editorHeight > bottom - top - edgeGap * 2
              ? above
              : Math.max(0, overflow);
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
  /**
   * While the sheet drops with the keyboard, has the next commit continue the
   * drop. Any commit without an animation would end the drop at once, so call
   * this just before each change that lands during it.
   */
  const joinKeyboardDrop = useCallback(() => {
    const rest = dropEnds.current - Date.now();
    if (rest > 16) LayoutAnimation.configureNext(keyboardDrop(rest));
  }, []);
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
    const lift = (inset: number, animation: LayoutAnimationConfig | null) => {
      if (!liftsSheet || inset === insetNow.current) return;
      insetNow.current = inset;
      // A configured animation runs on the next commit, so only a real change
      // asks for one.
      if (animation) LayoutAnimation.configureNext(animation);
      setKeyboardInset(inset);
    };
    const willShow = Keyboard.addListener('keyboardWillShow', (event) => {
      // Only an opening keyboard: the sheet's measured space still leaves it out.
      if (!Keyboard.isVisible?.())
        keyboardTop.current = event.endCoordinates.screenY;
      const screenY = event.endCoordinates.screenY;
      dropEnds.current = 0;
      lift(
        screenY > 0
          ? Math.max(0, Dimensions.get('window').height - screenY)
          : 0,
        event.duration ? keyboardLift : null,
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
      // The sheet follows the keyboard down, and its home-indicator pad comes
      // back in the same animation. Reduce Motion drops it at once.
      const animates = !!event?.duration && !reduced.current;
      if (animates && insetNow.current > 0)
        dropEnds.current = Date.now() + dropDuration;
      lift(0, animates ? keyboardDrop(dropDuration) : null);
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
  }, [revealEditor]);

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
    joinKeyboardDrop,
    revealEditor,
    cancelReveal,
    onViewportLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
      if (layout.height !== viewportNow.current) {
        viewportNow.current = layout.height;
        joinKeyboardDrop();
        setViewportHeight(layout.height);
      }
      revealEditor();
    },
    onScrollOffsetChange,
  };
}
