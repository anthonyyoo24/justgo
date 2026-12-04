import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Mask,
  Pattern,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { useReduceMotion } from '../../../platform/motion/motion';
import { stopPaint } from '../../../theme/stop-paint';
import { fontFamilies } from '../../../theme/tokens';
import { ContinueButton } from '../components/ContinueButton';
import { OnboardingScaffold } from '../components/OnboardingScaffold';
import { useOnboarding } from '../OnboardingProvider';
import { approachScore } from '../score';
import { ScoreCard } from './ScoreCard';

/** The board's card: 318×540 at 36pt margins. */
const boardSize = { width: 318, height: 540 };
/** How wide a fingertip scratches. */
const brush = 24;
/** Points closer than this to the last one add nothing worth drawing. */
const step = 6;
/** The foil comes off once this share of it is scratched. */
const revealShare = 0.5;
const grid = { columns: 10, rows: 16 };

type Point = { readonly x: number; readonly y: number };

/**
 * Marks the coarse grid cells a point clears, so the foil can tell how much
 * of it is gone without reading pixels.
 */
function clearCells(
  cleared: Set<number>,
  point: Point,
  size: { width: number; height: number },
) {
  const cellWidth = size.width / grid.columns;
  const cellHeight = size.height / grid.rows;
  for (let row = 0; row < grid.rows; row += 1) {
    for (let column = 0; column < grid.columns; column += 1) {
      const dx = (column + 0.5) * cellWidth - point.x;
      const dy = (row + 0.5) * cellHeight - point.y;
      if (dx * dx + dy * dy <= brush * brush) {
        cleared.add(row * grid.columns + column);
      }
    }
  }
}

/**
 * JG 32: a foil over the score card. Scratching wears it away, and once half
 * of it is gone it fades out and Continue opens. A screen reader activates it
 * to reveal the card at once, and Reduce Motion drops the fade.
 */
export function ScratchScreen() {
  const { answers, next } = useOnboarding();
  const result = useMemo(() => approachScore(answers), [answers]);
  const reduceMotion = useReduceMotion();
  const [revealed, setRevealed] = useState(false);
  const [gone, setGone] = useState(false);
  const [points, setPoints] = useState<readonly Point[]>([]);
  const [size, setSize] = useState(boardSize);
  const [opacity] = useState(() => new Animated.Value(1));
  const cleared = useRef(new Set<number>());
  const last = useRef<Point | null>(null);

  const reveal = useCallback(() => {
    setRevealed(true);
    if (reduceMotion) {
      setGone(true);
      return;
    }
    Animated.timing(opacity, {
      toValue: 0,
      duration: 350,
      useNativeDriver: true,
    }).start(() => setGone(true));
  }, [opacity, reduceMotion]);

  const scratch = useCallback(
    (point: Point, fresh: boolean) => {
      if (revealed) return;
      const previous = last.current;
      if (
        !fresh &&
        previous &&
        Math.hypot(point.x - previous.x, point.y - previous.y) < step
      ) {
        return;
      }
      last.current = point;
      setPoints((drawn) => [...drawn, point]);
      clearCells(cleared.current, point, size);
      if (cleared.current.size >= grid.columns * grid.rows * revealShare) {
        reveal();
      }
    },
    [revealed, reveal, size],
  );

  // A move is measured from where the touch began in page coordinates, so a
  // touch that lands on the drawing inside the foil still maps onto the foil.
  const origin = useRef({ x: 0, y: 0, pageX: 0, pageY: 0 });
  const responder = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    // Refusing to hand the touch over also stops the scaffold from scrolling.
    onResponderTerminationRequest: () => false,
    onResponderGrant: (event: GestureResponderEvent) => {
      const { locationX, locationY, pageX, pageY } = event.nativeEvent;
      origin.current = { x: locationX, y: locationY, pageX, pageY };
      scratch({ x: locationX, y: locationY }, true);
    },
    onResponderMove: (event: GestureResponderEvent) => {
      const { pageX, pageY } = event.nativeEvent;
      const start = origin.current;
      scratch(
        { x: start.x + pageX - start.pageX, y: start.y + pageY - start.pageY },
        false,
      );
    },
  };

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) setSize({ width, height });
  };

  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === 'activate' && !revealed) reveal();
  };

  return (
    <OnboardingScaffold
      contentTop={150}
      footer={<ContinueButton disabled={!revealed} onPress={next} />}
    >
      <View style={styles.frame}>
        <View
          accessibilityElementsHidden={!revealed}
          importantForAccessibility={revealed ? 'auto' : 'no-hide-descendants'}
        >
          <ScoreCard result={result} />
        </View>
        {!gone && (
          <Animated.View
            {...responder}
            accessible
            accessibilityRole="button"
            accessibilityLabel="Scratch to reveal"
            accessibilityHint="Reveals your approach score"
            accessibilityActions={[{ name: 'activate' }]}
            onAccessibilityAction={onAccessibilityAction}
            onLayout={onLayout}
            style={[styles.foil, { opacity }]}
          >
            <View style={styles.clip}>
              <Svg width={size.width} height={size.height}>
                <Defs>
                  <LinearGradient id="foil" x1="0" y1="0" x2="1" y2="1">
                    <Stop offset="0" {...stopPaint('#FFE9D6')} />
                    <Stop offset="0.45" {...stopPaint('#F2C29B')} />
                    <Stop offset="0.6" {...stopPaint('#FCE1CB')} />
                    <Stop offset="1" {...stopPaint('#D9A57C')} />
                  </LinearGradient>
                  <Pattern
                    id="dots"
                    width={16}
                    height={16}
                    patternUnits="userSpaceOnUse"
                  >
                    <Circle cx={8} cy={8} r={1.3} fill="#fff" opacity={0.28} />
                  </Pattern>
                  <Mask id="scratched">
                    <Rect width={size.width} height={size.height} fill="#fff" />
                    {points.map((point, index) => (
                      <Circle
                        key={index}
                        cx={point.x}
                        cy={point.y}
                        r={brush}
                        fill="#000"
                      />
                    ))}
                  </Mask>
                </Defs>
                <G mask="url(#scratched)">
                  <Rect
                    width={size.width}
                    height={size.height}
                    fill="url(#foil)"
                  />
                  <Rect
                    width={size.width}
                    height={size.height}
                    fill="url(#dots)"
                  />
                  <SvgText
                    x={size.width / 2}
                    y={size.height / 2 + 6}
                    textAnchor="middle"
                    fontFamily={fontFamilies.display}
                    fontWeight="700"
                    fontSize={24}
                    fill="#102C49"
                  >
                    Scratch to reveal
                  </SvgText>
                </G>
              </Svg>
            </View>
          </Animated.View>
        )}
      </View>
    </OnboardingScaffold>
  );
}

const styles = StyleSheet.create({
  frame: { minHeight: boardSize.height },
  foil: {
    ...StyleSheet.absoluteFill,
    borderRadius: 20,
    boxShadow: '0 4px 0 #B98A64',
  },
  clip: { flex: 1, borderRadius: 20, overflow: 'hidden' },
});
