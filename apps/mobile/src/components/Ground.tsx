import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Defs,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { useTheme } from '../platform/appearance/appearance';
import type { ThemeColors } from '../theme/palettes';
import { stopPaint } from '../theme/stop-paint';

// Every board paints its ground as
// `radial-gradient(120% 55% at 50% -8%, glow 0%, transparent <reach>)` over a
// linear gradient stopped at 0, 42% and 100%. SVG on the web ignores a radial
// gradient's `rx` and `ry`, so the layer draws a circle of radius 66 in a
// 55 x 120 box stretched over the screen: 66 is 120% of 55 and 55% of 120.
const box = { width: 55, height: 120 };
const glowRadius = 66;
const glowCenterY = -0.08 * box.height;
const middleStop = 0.42;
// The boards draw each bloom 470pt wide, 40pt past a 390pt screen per side.
const bloomWidth = 470;

export type GroundBloomName = keyof ThemeColors['groundBloom'];

/**
 * The theme's ground, drawn behind a whole screen: its gradient, its top glow
 * (the stronger settings glow where the screen's board draws it) and, where
 * the board draws one, a bloom behind the hero.
 */
export function Ground({
  bloom,
  glow: glowName = 'screen',
}: {
  bloom?: GroundBloomName;
  glow?: 'screen' | 'settings';
}) {
  const { colors } = useTheme();
  const id = `ground-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`;
  const gradient = colors.backgroundGradient;
  const { color: glow, reach } =
    glowName === 'settings'
      ? colors.settingsGlow
      : { color: colors.backgroundGlow, reach: colors.backgroundGlowReach };
  const shape = bloom ? colors.groundBloom[bloom] : null;
  return (
    <View
      testID="screen-ground"
      aria-hidden
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
    >
      <Svg
        style={StyleSheet.absoluteFill}
        width="100%"
        height="100%"
        viewBox={`0 0 ${box.width} ${box.height}`}
        preserveAspectRatio="none"
      >
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" {...stopPaint(gradient[0])} />
            <Stop offset={middleStop} {...stopPaint(gradient[1])} />
            <Stop offset="1" {...stopPaint(gradient[2])} />
          </LinearGradient>
          <RadialGradient
            id={`${id}-glow`}
            gradientUnits="userSpaceOnUse"
            cx={box.width / 2}
            cy={glowCenterY}
            r={glowRadius}
          >
            <Stop offset="0" {...stopPaint(glow)} />
            <Stop offset={reach} {...stopPaint(glow, 0)} />
          </RadialGradient>
        </Defs>
        <Rect
          testID="screen-ground-fill"
          width={box.width}
          height={box.height}
          fill={`url(#${id})`}
        />
        <Rect
          testID="screen-ground-glow"
          width={box.width}
          height={box.height}
          fill={`url(#${id}-glow)`}
        />
      </Svg>
      {shape && (
        <Svg
          testID="screen-ground-bloom"
          style={[styles.bloom, { top: shape.top, height: shape.height }]}
          width={bloomWidth}
          height={shape.height}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <Defs>
            <RadialGradient
              id={`${id}-bloom`}
              gradientUnits="userSpaceOnUse"
              cx={50}
              cy={50}
              r={50}
            >
              {shape.stops.map((stop) => (
                <Stop
                  key={stop.offset}
                  offset={stop.offset}
                  {...stopPaint(stop.color)}
                />
              ))}
            </RadialGradient>
          </Defs>
          <Rect width={100} height={100} fill={`url(#${id}-bloom)`} />
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bloom: {
    position: 'absolute',
    left: '50%',
    marginLeft: -bloomWidth / 2,
    width: bloomWidth,
  },
});
