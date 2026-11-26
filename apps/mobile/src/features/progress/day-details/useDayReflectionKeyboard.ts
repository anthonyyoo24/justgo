import {
  createContext,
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
 * Lifts the day sheet with the keyboard and reports the list's height. The
 * list never scrolls on its own when the keyboard comes up: the sheet rising
 * with the keyboard keeps an open form where it was, and a scroll after the
 * keyboard settled read as a second, late move.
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

  useLayoutEffect(() => {
    reduced.current = reduceMotion;
  }, [reduceMotion]);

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
        event.duration ? keyboardRise : null,
      );
      setKeyboardVisible(true);
    });
    const didShow = Keyboard.addListener('keyboardDidShow', () =>
      setKeyboardVisible(true),
    );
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
  }, [keyboardLift]);

  return {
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
    onViewportLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
      setViewportHeight(layout.height),
  };
}
