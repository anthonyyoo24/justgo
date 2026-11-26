import type { ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useReduceMotion } from '../../platform/motion/motion';

// A sideways swipe past this distance, or a quick flick, closes the notice.
const closeDistance = 80;
const closeVelocity = 800;
const settleDuration = 180;

/** Lets the user swipe a notice left or right to close it. */
export function SwipeToClose({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}) {
  const reduced = useReduceMotion();
  const { width } = useWindowDimensions();
  const offset = useSharedValue(0);
  const swipe = usePanGesture({
    activeOffsetX: [-12, 12],
    failOffsetY: [-12, 12],
    onUpdate: (event) => {
      if (!reduced) offset.set(event.translationX);
    },
    onDeactivate: (event) => {
      const closing =
        !event.canceled &&
        (Math.abs(event.translationX) > closeDistance ||
          Math.abs(event.velocityX) > closeVelocity);
      if (!closing) {
        offset.set(reduced ? 0 : withTiming(0, { duration: settleDuration }));
        return;
      }
      if (reduced) {
        scheduleOnRN(onClose);
        return;
      }
      const away = (event.translationX || event.velocityX) < 0 ? -width : width;
      offset.set(
        withTiming(away, { duration: settleDuration }, (done) => {
          if (done) scheduleOnRN(onClose);
        }),
      );
    },
    onFinalize: (event) => {
      if (event.canceled) offset.set(0);
    },
  });
  const motion = useAnimatedStyle(() => ({
    opacity: 1 - Math.min(0.7, Math.abs(offset.get()) / (width || 1)),
    transform: [{ translateX: offset.get() }],
  }));
  return (
    <GestureDetector gesture={swipe}>
      <Animated.View collapsable={false} style={motion}>
        {children}
      </Animated.View>
    </GestureDetector>
  );
}
