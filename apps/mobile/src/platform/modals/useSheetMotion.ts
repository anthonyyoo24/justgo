import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, useWindowDimensions } from 'react-native';

/** Where a swipe let go of the sheet, and how fast it was moving down. */
export type SheetSwipe = { from: number; speed: number };

const exitDuration = 220;

/**
 * The slide away's length and curve over `distance`. From rest it eases in
 * over 220 ms. After a swipe it starts at the finger's speed (points per
 * millisecond), so the swipe and the slide read as one motion: on the owner's
 * phone a fast swipe stalled into a second, separate slide (2026-12-02). A
 * finger faster than the slide's average carries on at its own speed, and a
 * slower one speeds up from there.
 */
export function exitMotion(distance: number, speed = 0) {
  const slope = (speed * exitDuration) / Math.max(1, distance);
  if (!(slope > 0))
    return { duration: exitDuration, easing: Easing.in(Easing.cubic) };
  if (slope >= 1)
    return { duration: Math.max(120, distance / speed), easing: Easing.linear };
  // A bezier's first control point sets its starting slope.
  return {
    duration: exitDuration,
    easing: Easing.bezier(0.3, 0.3 * slope, 0.7, 0.6),
  };
}

// Animate only the panel; its full-screen backdrop is a stationary sibling.
export function useSheetMotion(
  visible: boolean,
  onClose: () => void,
  reduceMotion: boolean,
) {
  const { height } = useWindowDimensions();
  const [offset] = useState(() => new Animated.Value(height));
  const [backdropVisible, setBackdropVisible] = useState(true);
  const openingStarted = useRef(false);
  const closing = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    if (reduceMotion && visible) {
      offset.stopAnimation();
      if (closing.current) {
        closing.current = false;
        offset.setValue(height);
        onClose();
      } else {
        offset.setValue(0);
      }
    }
  }, [visible, height, offset, onClose, reduceMotion]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      closing.current = false;
      offset.stopAnimation();
    };
  }, [offset]);

  const open = useCallback(() => {
    // Layout/show may both fire; never reset a slide that's already started.
    // They may also arrive after a close began. Starting the slide in then
    // would cut off the close, so onClose would never run.
    if (!alive.current || !visible || openingStarted.current || closing.current)
      return;
    openingStarted.current = true;
    if (reduceMotion) {
      offset.setValue(0);
      return;
    }
    Animated.timing(offset, {
      toValue: 0,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [visible, offset, reduceMotion]);

  const slideAway = useCallback(
    (swipe?: SheetSwipe) => {
      if (!alive.current || closing.current) return;
      closing.current = true;
      openingStarted.current = true;
      setBackdropVisible(false);
      if (reduceMotion) {
        offset.setValue(height);
        closing.current = false;
        onClose();
        return;
      }
      Animated.timing(offset, {
        toValue: height,
        ...exitMotion(height - (swipe?.from ?? 0), swipe?.speed),
        useNativeDriver: Platform.OS !== 'web',
      }).start(({ finished }) => {
        if (finished && closing.current && alive.current) {
          closing.current = false;
          onClose();
        }
      });
    },
    [height, offset, onClose, reduceMotion],
  );
  const close = useCallback(() => slideAway(), [slideAway]);
  /** Closes from a swipe, carrying its speed into the slide away. */
  const closeFromSwipe = useCallback(
    (swipe: SheetSwipe) => slideAway(swipe),
    [slideAway],
  );
  // Read in gesture handlers, so a drag never stops a close partway.
  const isClosing = useCallback(() => closing.current, []);
  return {
    offset,
    open,
    close,
    closeFromSwipe,
    isClosing,
    backdropVisible,
    reduceMotion,
  };
}
