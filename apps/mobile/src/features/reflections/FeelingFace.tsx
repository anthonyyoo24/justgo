import Svg, {
  Circle,
  Defs,
  G,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import type { FeelingCode } from '@justgo/contracts';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../platform/appearance/appearance';
import { colors } from '../../theme/tokens';
import { stopPaint } from '../../theme/stop-paint';

// The ring sits outside the face, a 3pt gap then a 2.5pt line, so choosing a
// face never moves the row. It is an SVG stroke because web snaps a 2.5pt
// border to whole pixels.
const ringGap = 3;
const ringWidth = 2.5;
const ringInset = ringGap + ringWidth;

// The boards draw each face's eyes and mouth in a 36pt box.
const faceBox = 36;

const faces: Record<
  FeelingCode,
  { center: string; edge: string; mouth: string }
> = {
  a_lot_worse: {
    center: '#D0A0B0',
    edge: colors.feelingMuchLess,
    mouth: 'M10.8 26.1 Q18 15.7 25.2 26.1',
  },
  a_little_worse: {
    center: '#F8D1B9',
    edge: colors.feelingLess,
    mouth: 'M10.8 24.6 Q18 19.4 25.2 24.6',
  },
  about_the_same: {
    center: '#FFEBC3',
    edge: '#FFE3A6',
    mouth: 'M10.8 23 Q18 23 25.2 23',
  },
  a_little_better: {
    center: '#C6E8DB',
    edge: colors.feelingMore,
    mouth: 'M10.8 21.5 Q18 26.7 25.2 21.5',
  },
  a_lot_better: {
    center: '#7ACB9F',
    edge: colors.feelingMuchMore,
    mouth: 'M10.8 20 Q18 30.4 25.2 20',
  },
};

export function FeelingFace({
  feeling,
  selected,
  size,
  faceSize,
  glow = true,
}: {
  feeling: FeelingCode;
  selected: boolean;
  /** Board AF2 rings the chosen face with no glow. */
  glow?: boolean;
  /** The disc's diameter. */
  size: number;
  /** The box the eyes and mouth fill: 36 on a 52 disc (R1), 17 on a 22 chip (D2). */
  faceSize: number;
}) {
  const face = faces[feeling];
  const gradient = `feeling-${feeling}`;
  const theme = useTheme().colors;
  const ringSize = size + 2 * ringInset;
  const faceOffset = (size - faceSize) / 2;
  return (
    <View
      testID="feeling-disc"
      style={[
        { width: size, height: size, borderRadius: size / 2 },
        // Board R3 lifts each unchosen cream face; the chosen one wears its ring.
        !selected &&
          theme.feelingShadow !== null && { boxShadow: theme.feelingShadow },
      ]}
    >
      {selected && (
        <View
          testID="feeling-ring"
          pointerEvents="none"
          style={[
            styles.ring,
            glow && { boxShadow: `0px 0px 18px 4px ${theme.selectionGlow}` },
          ]}
        >
          <Svg width={ringSize} height={ringSize} aria-hidden>
            <Circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={(ringSize - ringWidth) / 2}
              fill="none"
              stroke={theme.primary}
              strokeWidth={ringWidth}
            />
          </Svg>
        </View>
      )}
      <Svg width={size} height={size} aria-hidden>
        <Defs>
          <RadialGradient id={gradient} cx="50%" cy="40%" rx="60%" ry="60%">
            <Stop offset="0" {...stopPaint(face.center)} />
            <Stop offset="1" {...stopPaint(face.edge)} />
          </RadialGradient>
        </Defs>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={size / 2}
          fill={`url(#${gradient})`}
        />
        <G
          testID="feeling-features"
          transform={`translate(${faceOffset} ${faceOffset}) scale(${faceSize / faceBox})`}
        >
          <Circle cx="12.6" cy="15.1" r="2" fill={colors.feelingInk} />
          <Circle cx="23.4" cy="15.1" r="2" fill={colors.feelingInk} />
          <Path
            d={face.mouth}
            fill="none"
            stroke={colors.feelingInk}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    top: -ringInset,
    left: -ringInset,
    right: -ringInset,
    bottom: -ringInset,
    borderRadius: 999,
  },
});
