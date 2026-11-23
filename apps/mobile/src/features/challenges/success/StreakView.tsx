import { useContext, useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { useTheme } from '../../../platform/appearance/appearance';
import { MotionContext } from '../../../platform/motion/motion';
import { fontFamilies, layout, radii } from '../../../theme/tokens';
import {
  flame,
  flameSway,
  frame,
  streakMotionEnd,
  streakRise,
  streakTimeline,
  type Track,
} from './motion';
import { flameArt } from './palette';
import { along, degrees, Ground, sampled, useNativeDriver } from './scene';

/** The flame grows and sways about the middle of its base. */
const flameOrigin = '50% 96%';
const swayAngle = (p: number) => flameSway.angle * Math.sin(2 * Math.PI * p);
const swayStretch = (p: number) =>
  1 + flameSway.stretch * Math.sin(4 * Math.PI * p + Math.PI / 2);

/**
 * The streak screen from the motion board: a flame grows with one overshoot,
 * the day of the streak rises in under it, and Continue follows. The flame
 * then sways gently. With reduced motion it shows the final frame and stays
 * still.
 */
export function StreakView({
  days,
  onContinue,
}: {
  days: number;
  onContinue: () => void;
}) {
  const { appearance, colors } = useTheme();
  const art = flameArt[appearance];
  // Fixtures and tests outside the motion provider stay still.
  const reduceMotion = useContext(MotionContext)?.reduceMotion ?? true;
  const { width, fontScale } = useWindowDimensions();
  const scale = Math.min(width, layout.maxContentWidth) / frame.width;
  const textScale = scale * Math.max(1, fontScale);

  const [clock] = useState(
    () => new Animated.Value(reduceMotion ? streakMotionEnd : 0),
  );
  const [sway] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduceMotion) {
      clock.setValue(streakMotionEnd);
      sway.setValue(0);
      return;
    }
    clock.setValue(0);
    const show = Animated.timing(clock, {
      toValue: streakMotionEnd,
      duration: streakMotionEnd,
      easing: Easing.linear,
      useNativeDriver,
    });
    const idle = Animated.loop(
      Animated.timing(sway, {
        toValue: 1,
        duration: flameSway.duration,
        easing: Easing.linear,
        useNativeDriver,
      }),
    );
    const settle = setTimeout(() => idle.start(), flameSway.start);
    show.start();
    return () => {
      clearTimeout(settle);
      show.stop();
      idle.stop();
    };
  }, [clock, reduceMotion, sway]);

  const rise = (track: Track, distance: number) => ({
    opacity: along(clock, track),
    transform: [
      {
        translateY: along(clock, track).interpolate({
          inputRange: [0, 1],
          outputRange: [distance * scale, 0],
        }),
      },
    ],
  });
  const flameWidth = flame.width * scale;
  const flameHeight = flame.height * scale;

  return (
    <SafeAreaView
      testID="streak-surface"
      style={[styles.safe, { backgroundColor: colors.background }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <Ground
        id="streak-ground"
        gradient={colors.backgroundGradient}
        glow={colors.backgroundGlow}
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View
          testID="streak-content"
          style={[styles.content, { paddingHorizontal: 24 * scale }]}
        >
          <View
            style={[
              styles.art,
              { height: (flame.top + flame.height + 24) * scale },
            ]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Animated.View
              testID="streak-flame"
              style={{
                position: 'absolute',
                left: '50%',
                marginLeft: -flameWidth / 2,
                top: flame.top * scale,
                width: flameWidth,
                height: flameHeight,
                transformOrigin: flameOrigin,
                opacity: along(clock, streakTimeline.flameOpacity),
                transform: [{ scale: along(clock, streakTimeline.flameScale) }],
              }}
            >
              <Animated.View
                style={{
                  transformOrigin: flameOrigin,
                  transform: [
                    { rotate: degrees(sampled(sway, swayAngle, 0, 1, 24)) },
                    { scaleY: sampled(sway, swayStretch, 0, 1, 24) },
                  ],
                }}
              >
                <Svg
                  width={flameWidth}
                  height={flameHeight}
                  viewBox={flame.viewBox}
                >
                  <Defs>
                    <LinearGradient
                      id="streak-flame"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <Stop offset="0" stopColor={art.top} />
                      <Stop offset="0.5" stopColor={art.mid} />
                      <Stop offset="1" stopColor={art.bottom} />
                    </LinearGradient>
                    <LinearGradient
                      id="streak-flame-core"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <Stop offset="0" stopColor={art.bottom} />
                      <Stop offset="1" stopColor={art.core} />
                    </LinearGradient>
                  </Defs>
                  <Path d={flame.outer} fill="url(#streak-flame)" />
                  <Path d={flame.core} fill="url(#streak-flame-core)" />
                </Svg>
              </Animated.View>
            </Animated.View>
          </View>
          <Animated.View
            testID="streak-title"
            style={[styles.copy, rise(streakTimeline.title, streakRise.title)]}
          >
            <Text
              style={[
                styles.eyebrow,
                {
                  color: colors.sectionLabel,
                  fontSize: 12 * scale,
                  lineHeight: 16 * textScale,
                  letterSpacing: 0.9 * scale,
                },
              ]}
            >
              Current streak
            </Text>
            <Text
              accessibilityRole="header"
              style={[
                styles.heading,
                {
                  color: colors.text,
                  marginTop: 8 * scale,
                  fontSize: 31 * scale,
                  lineHeight: 34 * textScale,
                  letterSpacing: -0.6 * scale,
                },
              ]}
            >
              {`Day ${days} of your streak`}
            </Text>
          </Animated.View>
          <View style={styles.spacer} />
          <Animated.View
            testID="streak-action"
            style={[
              styles.action,
              { paddingBottom: 12 * scale },
              rise(streakTimeline.action, streakRise.action),
            ]}
          >
            <View style={[styles.lip, { backgroundColor: colors.primaryLip }]}>
              <PrimaryButton label="Continue" onPress={onContinue} />
            </View>
            <Text
              style={[
                styles.note,
                {
                  color: colors.mutedText,
                  marginTop: 14 * scale,
                  fontSize: 13 * scale,
                  lineHeight: 19 * textScale,
                },
              ]}
            >
              {days === 1
                ? 'You started a streak.\nFinish a challenge each day to keep it going.'
                : 'You are keeping your streak alive.\nFinish a challenge each day to keep it going.'}
            </Text>
          </Animated.View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center' },
  content: { flexGrow: 1, width: '100%', maxWidth: 420, alignItems: 'center' },
  art: { width: '100%' },
  copy: { width: '100%', alignItems: 'center' },
  eyebrow: {
    fontFamily: fontFamilies.bold,
    fontWeight: '700',
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  heading: {
    width: '100%',
    fontFamily: fontFamilies.display,
    fontWeight: '700',
    textAlign: 'center',
  },
  note: {
    width: '100%',
    fontFamily: fontFamilies.regular,
    fontWeight: '400',
    textAlign: 'center',
  },
  spacer: { flexGrow: 1, minHeight: 24 },
  action: { width: '100%' },
  lip: { borderRadius: radii.pill, paddingBottom: 4 },
});
