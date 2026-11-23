import { useEffect, useId, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useReduceMotion } from '../../../platform/motion/motion';
import { useTheme } from '../../../platform/appearance/appearance';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

// One clock keeps the calendar and summary highlights moving together.
export function useProgressShimmer(loading: boolean) {
  const reduceMotion = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!loading || reduceMotion) return;
    progress.setValue(0);
    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 2000,
        easing: Easing.linear,
        isInteraction: false,
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [loading, progress, reduceMotion]);
  return loading && !reduceMotion ? progress : null;
}

export function ProgressSkeleton({
  animation,
  style,
  testID,
}: {
  animation: Animated.Value | null;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const [width, setWidth] = useState(0);
  const gradientId = `progress-shine-${useId().replace(/:/g, '')}`;
  const { colors } = useTheme();
  return (
    <View
      testID={testID}
      aria-hidden
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={[styles.rectangle, { backgroundColor: colors.chip }, style]}
    >
      {animation && width > 0 && (
        <Animated.View
          testID="progress-shimmer-band"
          style={[
            styles.band,
            {
              width,
              transform: [
                {
                  translateX: animation.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-width, width],
                  }),
                },
              ],
            },
          ]}
        >
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0.35">
                <Stop
                  offset="0"
                  stopColor={colors.background}
                  stopOpacity="0"
                />
                <Stop
                  offset="0.5"
                  stopColor={colors.background}
                  stopOpacity="0.95"
                />
                <Stop
                  offset="1"
                  stopColor={colors.background}
                  stopOpacity="0"
                />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill={`url(#${gradientId})`} />
          </Svg>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rectangle: {
    pointerEvents: 'none',
    borderRadius: 4,
    overflow: 'hidden',
  },
  band: { position: 'absolute', left: 0, top: 0, bottom: 0 },
});
