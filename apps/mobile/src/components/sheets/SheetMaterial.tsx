import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Defs,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import type { GradientStop } from '../../theme/palettes';
import { stopPaint } from '../../theme/stop-paint';

export const sheetRadius = 32;

/**
 * A sheet's top-to-bottom fill and the soft glow near its top edge. It fills
 * its parent, clipped to the sheet's rounded top, and draws under the content.
 * A dialog in the same material passes `radius` to round every corner.
 */
export function SheetMaterial({
  fill,
  glow,
  testID,
  radius,
}: {
  fill: readonly [string, string];
  glow: readonly GradientStop[];
  testID: string;
  radius?: number;
}) {
  const id = useId().replace(/:/g, '');
  return (
    <View
      testID={`${testID}-material`}
      aria-hidden
      pointerEvents="none"
      style={[
        styles.material,
        radius !== undefined && { borderRadius: radius },
      ]}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={`fill-${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" {...stopPaint(fill[0])} />
            <Stop offset="1" {...stopPaint(fill[1])} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#fill-${id})`} />
      </Svg>
      {/* The box carries the boards' offsets, so the glow centers on the
          sheet. A sized Svg would keep the sheet's width and sit 40 left. */}
      <View testID={`${testID}-glow`} style={styles.glow}>
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id={`glow-${id}`} cx="50%" cy="50%" r="50%">
              {glow.map((stop) => (
                <Stop
                  key={stop.offset}
                  offset={stop.offset}
                  {...stopPaint(stop.color)}
                />
              ))}
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#glow-${id})`} />
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  material: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderTopLeftRadius: sheetRadius,
    borderTopRightRadius: sheetRadius,
    overflow: 'hidden',
  },
  // The boards' glow box: 40 past each side, 90 above the edge, 260 tall.
  glow: { position: 'absolute', top: -90, left: -40, right: -40, height: 260 },
});
