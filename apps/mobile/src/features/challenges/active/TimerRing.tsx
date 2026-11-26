import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  FeDropShadow,
  Filter,
  G,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import { useTheme } from '../../../platform/appearance/appearance';
import { useSvgId } from '../success/scene';
import { stopPaint } from '../../../theme/stop-paint';

// Board AC1N draws a 236pt ring of radius 113 with a 10pt stroke.
const box = 236;
const radius = 113;
const stroke = 10;
// The cream board fills the ring with a 216pt light disc that fades out.
const discRadius = 108;
// AC1NC rings the timer with a soft 380pt halo sharing its center.
const haloBox = 380;
const circumference = 2 * Math.PI * radius;
// The glow layer reaches past the ring by this share of its size on each
// side, room for the widest drop-shadow (16pt) to fade out.
const spill = 0.22;

/**
 * Draw the countdown inside a ring whose arc shows the time left, lit by the
 * theme's drop-shadows (boards AC1N and AC1NC). The boards' glow is still and
 * the arc steps with the countdown, so nothing here animates.
 */
export function TimerRing({
  size,
  progress,
  children,
}: PropsWithChildren<{ size: number; progress: number }>) {
  const { colors } = useTheme();
  const glowId = useSvgId('active-ring-glow');
  const discId = useSvgId('active-ring-disc');
  const haloId = useSvgId('active-ring-halo');
  const halo = (size * haloBox) / box;
  const left = Math.min(1, Math.max(0, progress));
  const arc = left * circumference;
  const glowBox = box * (1 + 2 * spill);
  return (
    <View
      testID="active-timer-ring"
      style={[styles.ring, { width: size, height: size }]}
    >
      {colors.timerRingHalo.length > 0 && (
        <Svg
          testID="active-timer-halo"
          aria-hidden
          style={[
            styles.glow,
            {
              top: (size - halo) / 2,
              left: (size - halo) / 2,
              width: halo,
              height: halo,
            },
          ]}
          width={halo}
          height={halo}
          viewBox="0 0 100 100"
        >
          <Defs>
            <RadialGradient
              id={haloId}
              gradientUnits="userSpaceOnUse"
              cx={50}
              cy={50}
              r={50}
            >
              {colors.timerRingHalo.map((stop) => (
                <Stop
                  key={stop.offset}
                  offset={stop.offset}
                  {...stopPaint(stop.color)}
                />
              ))}
            </RadialGradient>
          </Defs>
          <Circle cx={50} cy={50} r={50} fill={`url(#${haloId})`} />
        </Svg>
      )}
      <View
        testID="active-timer-glow"
        aria-hidden
        style={[
          styles.glow,
          {
            top: -size * spill,
            left: -size * spill,
            width: size * (1 + 2 * spill),
            height: size * (1 + 2 * spill),
          },
        ]}
      >
        <Svg
          width="100%"
          height="100%"
          viewBox={`${-box * spill} ${-box * spill} ${glowBox} ${glowBox}`}
        >
          <Defs>
            {/* The boards light the ring with CSS drop-shadows: a blur
                radius of r is a Gaussian deviation of r / 2. */}
            <Filter
              id={glowId}
              x={-box * spill}
              y={-box * spill}
              width={glowBox}
              height={glowBox}
              filterUnits="userSpaceOnUse"
            >
              {colors.timerRingShadow.map((shadow, index) => (
                <FeDropShadow
                  key={index}
                  in={index === 0 ? 'SourceGraphic' : `glow-${index - 1}`}
                  result={`glow-${index}`}
                  dx={0}
                  dy={0}
                  stdDeviation={shadow.blur / 2}
                  floodColor={shadow.color}
                />
              ))}
            </Filter>
          </Defs>
          <G testID="active-timer-shadow" filter={`url(#${glowId})`}>
            <Circle
              cx={box / 2}
              cy={box / 2}
              r={radius}
              stroke={colors.timerRingTrack}
              strokeWidth={stroke}
              fill="none"
            />
            {arc > 0 && (
              <Circle
                cx={box / 2}
                cy={box / 2}
                r={radius}
                stroke={colors.timerRing}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={`${arc} ${circumference}`}
                fill="none"
                transform={`rotate(-90 ${box / 2} ${box / 2})`}
              />
            )}
          </G>
        </Svg>
      </View>
      <Svg
        aria-hidden
        style={StyleSheet.absoluteFill}
        width="100%"
        height="100%"
        viewBox={`0 0 ${box} ${box}`}
      >
        <Defs>
          <RadialGradient id={discId} cx="50%" cy="50%" r="50%">
            <Stop offset="0" {...stopPaint(colors.timerRingDisc)} />
            <Stop offset="0.6" {...stopPaint(colors.timerRingDisc, 0.58)} />
            <Stop offset="1" {...stopPaint(colors.timerRingDisc, 0)} />
          </RadialGradient>
        </Defs>
        <Circle
          testID="active-timer-disc"
          cx={box / 2}
          cy={box / 2}
          r={discRadius}
          fill={`url(#${discId})`}
        />
        <Circle
          testID="active-timer-track"
          cx={box / 2}
          cy={box / 2}
          r={radius}
          stroke={colors.timerRingTrack}
          strokeWidth={stroke}
          fill="none"
        />
        {arc > 0 && (
          <Circle
            testID="active-timer-arc"
            cx={box / 2}
            cy={box / 2}
            r={radius}
            stroke={colors.timerRing}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${arc} ${circumference}`}
            fill="none"
            transform={`rotate(-90 ${box / 2} ${box / 2})`}
          />
        )}
      </Svg>
      {children}
    </View>
  );
}
const styles = StyleSheet.create({
  ring: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: { position: 'absolute', pointerEvents: 'none' },
});
