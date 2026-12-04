import { useEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { ScaledText } from '../../../components/typography/ScaledText';
import { useReduceMotion } from '../../../platform/motion/motion';
import { fontFamilies } from '../../../theme/tokens';
import { IconChip } from '../components/IconChip';
import { displayFont, onboardingColors } from '../components/onboarding-style';
import type { ApproachScore, DimensionKey } from '../score';

const ringRadius = 54;
const ringLength = 2 * Math.PI * ringRadius;

const tints: Record<DimensionKey, string> = {
  confidence: '#E8B84A',
  flirting: '#E06A5A',
  courage: '#5DBB89',
  initiative: '#9C8AD9',
};

/** The board draws Courage and Initiative on a 34pt grid at 20pt. */
function wideGrid(children: ReactNode) {
  return <G transform="translate(-2.12 -2.12) scale(0.83)">{children}</G>;
}

const icons: Record<DimensionKey, ReactNode> = {
  confidence: (
    <>
      <Circle cx={12} cy={8} r={4} />
      <Path d="M4 21c1-4.5 4.5-6.5 8-6.5s7 2 8 6.5" />
    </>
  ),
  flirting: (
    <Path
      d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.3 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z"
      fill={tints.flirting}
      stroke="none"
    />
  ),
  courage: wideGrid(
    <Path
      d="M19.5 5.5L9.5 19h6.5l-2 9.5L24.5 15H18z"
      fill={tints.courage}
      stroke="none"
    />,
  ),
  initiative: wideGrid(
    <>
      <Path
        d="M8 27V8.5A1.5 1.5 0 019.5 7H20v20M20 7l6 2.5V27M5 27h24"
        strokeWidth={2.3}
      />
      <Circle cx={17} cy={17.5} r={1.4} fill={tints.initiative} stroke="none" />
    </>,
  ),
};

/** A dimension's bar, which slides out after `delay` ms (JG 33's `slide`). */
function Bar({
  percent,
  tint,
  delay,
  animate,
}: {
  percent: number;
  tint: string;
  delay: number;
  animate: boolean;
}) {
  const reduceMotion = useReduceMotion();
  const still = !animate || reduceMotion;
  const [grow] = useState(() => new Animated.Value(still ? 1 : 0));
  useEffect(() => {
    if (still) {
      grow.setValue(1);
      return;
    }
    const animation = Animated.timing(grow, {
      toValue: 1,
      delay,
      duration: 1000,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [grow, delay, still]);
  return (
    <View style={[styles.track, { backgroundColor: `${tint}33` }]}>
      <Animated.View
        style={[
          styles.fill,
          {
            backgroundColor: tint,
            width: grow.interpolate({
              inputRange: [0, 1],
              outputRange: ['0%', `${percent}%`],
            }),
          },
        ]}
      />
    </View>
  );
}

/**
 * The approach score card (JG 33): the ring with the score out of 100, the
 * four dimension bars with the lowest tagged, and the profile it names. The
 * scratch card (JG 32) hides the same card under its foil.
 */
export function ScoreCard({
  result,
  animate = false,
}: {
  result: ApproachScore;
  /** Slide the bars out, as JG 33 does on arrival. */
  animate?: boolean;
}) {
  return (
    <View style={styles.card}>
      <View
        accessible
        accessibilityLabel={`Approach score ${result.score} out of 100`}
        style={styles.ring}
      >
        <Svg width={128} height={128} viewBox="0 0 128 128">
          <Circle
            cx={64}
            cy={64}
            r={ringRadius}
            fill="none"
            stroke={onboardingColors.track}
            strokeWidth={9}
          />
          <Circle
            cx={64}
            cy={64}
            r={ringRadius}
            fill="none"
            stroke={onboardingColors.peach}
            strokeWidth={9}
            strokeLinecap="round"
            strokeDasharray={ringLength}
            strokeDashoffset={ringLength * (1 - result.score / 100)}
            transform="rotate(-90 64 64)"
          />
        </Svg>
        <View style={styles.ringText}>
          <ScaledText maxFontSizeMultiplier={1.2} style={styles.score}>
            {result.score}
          </ScaledText>
          <ScaledText maxFontSizeMultiplier={1.4} style={styles.outOf}>
            / 100
          </ScaledText>
        </View>
      </View>
      <View style={styles.rows}>
        {result.dimensions.map((dimension, index) => {
          const tint = tints[dimension.key];
          const lowest = dimension.key === result.lowest;
          return (
            <View
              key={dimension.key}
              accessible
              accessibilityLabel={`${dimension.label}${lowest ? ', lowest' : ''}, ${dimension.percent}%`}
              style={styles.row}
            >
              <IconChip tint={tint}>{icons[dimension.key]}</IconChip>
              <View style={styles.rowBody}>
                <View style={styles.rowHead}>
                  <View style={styles.rowName}>
                    <ScaledText style={styles.label}>
                      {dimension.label}
                    </ScaledText>
                    {lowest && (
                      <ScaledText style={styles.lowest}>LOWEST</ScaledText>
                    )}
                  </View>
                  <ScaledText style={[styles.percent, { color: tint }]}>
                    {`${dimension.percent}%`}
                  </ScaledText>
                </View>
                <Bar
                  percent={dimension.percent}
                  tint={tint}
                  delay={400 + index * 150}
                  animate={animate}
                />
              </View>
            </View>
          );
        })}
      </View>
      <ScaledText accessibilityRole="header" style={styles.title}>
        {result.profile.title}
      </ScaledText>
      <ScaledText style={styles.body}>{result.profile.body}</ScaledText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    backgroundColor: onboardingColors.rowFill,
    borderWidth: 1,
    borderColor: onboardingColors.rowBorder,
    paddingVertical: 26,
    paddingHorizontal: 20,
  },
  ring: { alignSelf: 'center', width: 128, height: 128 },
  ringText: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  score: {
    ...displayFont,
    fontSize: 40,
    lineHeight: 44,
    color: onboardingColors.text,
  },
  outOf: {
    marginTop: 4,
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    lineHeight: 15,
    color: onboardingColors.muted,
  },
  rows: { marginTop: 22, gap: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  rowBody: { flex: 1, gap: 6 },
  rowHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
  },
  rowName: { flexDirection: 'row', alignItems: 'baseline', flexShrink: 1 },
  label: {
    fontFamily: fontFamilies.semibold,
    fontSize: 14.5,
    lineHeight: 17,
    color: onboardingColors.text,
  },
  lowest: {
    marginLeft: 7,
    fontFamily: fontFamilies.semibold,
    fontSize: 11,
    lineHeight: 13,
    letterSpacing: 0.3,
    color: onboardingColors.muted,
  },
  percent: {
    fontFamily: fontFamilies.bold,
    fontSize: 14.5,
    lineHeight: 17,
  },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  title: {
    ...displayFont,
    marginTop: 26,
    fontSize: 20,
    lineHeight: 25,
    color: onboardingColors.text,
  },
  body: {
    marginTop: 8,
    fontFamily: fontFamilies.medium,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(249, 239, 232, 0.80)',
  },
});
