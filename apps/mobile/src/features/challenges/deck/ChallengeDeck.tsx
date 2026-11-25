import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import type { Venue } from '@justgo/contracts';
import { useReduceMotion } from '../../../platform/motion/motion';
import { useHapticFeedback } from '../../../platform/haptics/haptics';
import { useTheme } from '../../../platform/appearance/appearance';
import { fontFamilies, challengeStyle } from '../../../theme/tokens';
import {
  cardVisual,
  deckMotion,
  restingMotion,
  swipeDirection,
  type DeckMotion,
} from './deck-model';
import { DeckCardFace } from './DeckCardFace';
import {
  challengeDeckCard,
  challengeDeckStage,
  challengeScale,
} from '../challenge-design';
import { useSvgId } from '../success/scene';
import { stopPaint } from '../../../theme/stop-paint';

export type DeckCard = { id: string; text: string };
// A queue advances within one frame; only the copy panel changes with its text.
const cardFrame = (scale: number) => ({
  width: challengeDeckCard.width * scale,
  height: challengeDeckCard.height * scale,
});
/**
 * Coordinate gesture/button actions with one authoritative queue settlement.
 * An accepted card stays departed while covered by the active modal; an
 * unconfirmed action restores it, and duplicate actions remain locked out.
 */
export function ChallengeDeck({
  cards,
  venue,
  label,
  turn,
  disabled = false,
  covered = false,
  onBusyChange,
  onAction,
  onCommit,
  onVisualReady,
}: {
  cards: readonly DeckCard[];
  venue: Venue;
  label: string;
  turn: number;
  disabled?: boolean;
  covered?: boolean;
  onBusyChange?: (busy: boolean) => void;
  onVisualReady?: (() => void) | undefined;
  // Resolve with the authoritative queue version, even when it did not advance.
  onAction: (direction: -1 | 1) => Promise<number | void>;
  // Runs when a card is released or a button pressed, before the exit animation.
  onCommit?: (direction: -1 | 1) => void;
}) {
  const { width } = useWindowDimensions();
  const scale = challengeScale(width);
  const { colors: theme } = useTheme();
  const motion = useSharedValue(restingMotion(turn));
  const locked = useSharedValue(false);
  // Which side of the commit line the drag is past: -1, 1, or 0 inside it.
  const armed = useSharedValue<-1 | 0 | 1>(0);
  const feedback = useHapticFeedback();
  const tick = useCallback(() => feedback('selection'), [feedback]);
  const busy = useRef(false),
    alive = useRef(true);
  const [working, setWorking] = useState(false);
  const visualReported = useRef(false);
  const reportVisualReady = useCallback(() => {
    if (visualReported.current || !onVisualReady) return;
    visualReported.current = true;
    onVisualReady();
  }, [onVisualReady]);
  const reduced = useReduceMotion();
  const [settlement, setSettlement] = useState<{
    from: number;
    to: number;
  } | null>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      cancelAnimation(motion);
      onBusyChange?.(false);
    };
  }, [motion, onBusyChange]);

  useEffect(() => {
    if (reduced) cancelAnimation(motion);
  }, [reduced, motion]);

  // Rebase only after React has committed the queue acknowledged by the action.
  // Resetting shared values in the promise's finally can reveal the old card
  // for a frame before the new props arrive on the native UI thread.
  useLayoutEffect(() => {
    // Acceptance does not advance the queue. Hold its departed card while the
    // opaque active surface opens, instead of animating it back underneath.
    if (covered) return;
    if (!busy.current) {
      motion.set(restingMotion(turn));
      return;
    }
    if (!settlement || turn < settlement.to) return;
    const unlock = () => {
      if (!alive.current) return;
      locked.set(false);
      busy.current = false;
      setWorking(false);
      setSettlement(null);
      onBusyChange?.(false);
    };
    if (turn === settlement.from && !reduced) {
      // An unconfirmed/failed save restores the same card without a snap.
      motion.set(
        withTiming(
          restingMotion(turn),
          { duration: deckMotion.settle },
          (done) => {
            if (done) scheduleOnRN(unlock);
          },
        ),
      );
    } else {
      motion.set(restingMotion(turn));
      unlock();
    }
  }, [turn, settlement, covered, reduced, motion, locked, onBusyChange]);

  async function commit(direction: -1 | 1) {
    if (busy.current) return;
    if (disabled || !cards.length) {
      locked.set(false);
      return;
    }
    busy.current = true;
    locked.set(true);
    setWorking(true);
    onBusyChange?.(true);
    onCommit?.(direction);
    const from = turn;
    const animation = new Promise<void>((resolve) => {
      if (reduced) {
        resolve();
        return;
      }
      motion.set(
        withTiming(
          {
            ...motion.get(),
            x: direction * (width + 320),
            progress: 1,
          },
          {
            duration: deckMotion.duration,
            easing: Easing.bezier(0.22, 1, 0.36, 1),
          },
          () => {
            // Reduced Motion can cancel an in-flight exit. Resolve its wait so
            // the accepted action still finishes; unmount is fenced below.
            scheduleOnRN(resolve);
          },
        ),
      );
    });
    await animation;
    if (!alive.current) return;
    let to = from;
    try {
      to = (await onAction(direction)) ?? from;
    } finally {
      if (alive.current) setSettlement({ from, to });
    }
  }
  const gesture = Gesture.Pan()
    .enabled(!disabled && !working && cards.length > 0)
    .activeOffsetX([-12, 12])
    .failOffsetY([-22, 22])
    .onUpdate((event) => {
      if (locked.get()) return;
      // Tick once as the drag crosses the line where a release would commit,
      // and again if it is pulled back inside.
      const x = event.translationX;
      const side = Math.abs(x) >= deckMotion.distance ? (x > 0 ? 1 : -1) : 0;
      if (side !== armed.get()) {
        armed.set(side);
        scheduleOnRN(tick);
      }
      if (!reduced) {
        motion.set({
          ...motion.get(),
          x: event.translationX,
          y: event.translationY * 0.35,
        });
      }
    })
    // eslint-disable-next-line react-hooks/refs -- Gesture Handler registers this callback; it does not run it during render.
    .onEnd((event) => {
      if (locked.get()) return;
      const direction = swipeDirection(event.translationX, event.velocityX);
      if (direction) {
        locked.set(true);
        scheduleOnRN(commit, direction);
      } else {
        motion.set(
          reduced
            ? restingMotion(turn)
            : withTiming(restingMotion(turn), { duration: deckMotion.settle }),
        );
      }
    })
    .onFinalize((_event, success) => {
      armed.set(0);
      if (!success && !locked.get()) {
        motion.set(
          reduced
            ? restingMotion(turn)
            : withTiming(restingMotion(turn), { duration: deckMotion.settle }),
        );
      }
    });
  return (
    <View style={styles.container}>
      <GestureDetector gesture={gesture}>
        <View
          testID="challenge-stage"
          collapsable={false}
          style={[
            styles.stage,
            {
              height: challengeDeckStage.height * scale,
              width: 292 * scale,
              // The boards set the buttons 70px below the card.
              marginBottom: (46 / 1.2) * scale + 8,
            },
          ]}
        >
          <DeckGlow scale={scale} />
          {cards.slice(0, 4).map((card, index) => (
            <DeckLayer
              key={card.id}
              index={index}
              turn={turn}
              motion={motion}
              reduced={reduced}
              card={card}
              venue={venue}
              label={label}
              scale={scale}
              onVisualReady={onVisualReady ? reportVisualReady : undefined}
            />
          ))}
        </View>
      </GestureDetector>
      <View testID="challenge-action-space" style={styles.actionSpace}>
        <View style={[styles.actions, { width: 292 * scale }]}>
          {([-1, 1] as const).map((direction) => {
            const accept = direction === 1;
            return (
              <Pressable
                key={direction}
                accessibilityRole="button"
                accessibilityLabel={
                  accept ? "I'll do it, accept challenge" : 'Skip challenge'
                }
                accessibilityState={{ disabled: disabled || working }}
                disabled={disabled || working || !cards.length}
                onPress={() => void commit(direction)}
                style={[
                  styles.button,
                  accept
                    ? {
                        flex: 1.4,
                        backgroundColor: theme.primary,
                        boxShadow: `0px 4px 0px ${theme.primaryLip}`,
                      }
                    : {
                        flex: 1,
                        borderWidth: 1.5,
                        backgroundColor: theme.secondary,
                        borderColor: theme.secondaryBorder,
                      },
                ]}
              >
                <Text
                  style={[
                    styles.buttonLabel,
                    { color: accept ? theme.onPrimary : theme.text },
                  ]}
                >
                  {accept ? "I'll do it" : 'Skip'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}
// Board A5 lights the deck from a little below the card's middle.
function DeckGlow({ scale }: { scale: number }) {
  const { colors } = useTheme();
  const id = useSvgId('deck-glow');
  const size = 392 * scale;
  return (
    <Svg
      testID="challenge-deck-glow"
      aria-hidden
      pointerEvents="none"
      width={size}
      height={size}
      style={[
        styles.glow,
        {
          top: '50%',
          left: '50%',
          marginTop: -size / 2 + 11 * scale,
          marginLeft: -size / 2,
        },
      ]}
    >
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" {...stopPaint(colors.deckGlow)} />
          <Stop offset="1" {...stopPaint(colors.deckGlow, 0)} />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}
function DeckLayer({
  index,
  turn,
  motion,
  reduced,
  card,
  venue,
  label,
  scale,
  onVisualReady,
}: {
  index: number;
  turn: number;
  motion: SharedValue<DeckMotion>;
  reduced: boolean;
  card: DeckCard;
  venue: Venue;
  label: string;
  scale: number;
  onVisualReady?: (() => void) | undefined;
}) {
  const { colors: theme } = useTheme();
  const [laidOut, setLaidOut] = useState(false);
  useEffect(() => {
    if (index === 0 && laidOut) onVisualReady?.();
  }, [index, laidOut, onVisualReady]);
  const slot = turn + index;
  const style = useAnimatedStyle(() => {
    const visual = cardVisual(
      slot,
      reduced ? restingMotion(turn) : motion.get(),
    );
    return {
      opacity: visual.opacity,
      transform: [
        { translateX: visual.x },
        { translateY: visual.y },
        { rotate: `${visual.angle}deg` },
      ],
    };
  });
  const contentStyle = useAnimatedStyle(() => ({
    opacity: cardVisual(slot, reduced ? restingMotion(turn) : motion.get())
      .contentOpacity,
  }));
  const isFront = index === 0;
  return (
    <Animated.View
      testID={isFront ? 'challenge-card' : `challenge-back-${card.id}`}
      accessible={isFront}
      accessibilityLabel={
        isFront ? `${label}. ${card.text}. Five minutes.` : undefined
      }
      aria-hidden={!isFront}
      accessibilityElementsHidden={!isFront}
      importantForAccessibility={isFront ? 'auto' : 'no-hide-descendants'}
      onLayout={
        onVisualReady
          ? ({ nativeEvent: { layout } }) => {
              if (layout.width > 0 && layout.height > 0) setLaidOut(true);
            }
          : undefined
      }
      style={[
        styles.card,
        cardFrame(scale),
        {
          backgroundColor: theme.card,
          borderColor: theme.cardBorder,
          borderWidth: 1.5,
          // Boards A5 and A6 round the 268pt card at 26 on a 390pt screen.
          borderRadius: challengeDeckCard.radius * scale,
          boxShadow: isFront ? theme.cardShadow : theme.cardBackShadow,
          zIndex: 4 - index,
          pointerEvents: isFront ? 'auto' : 'none',
          // Back cards fan from their bottom center, as the boards draw them.
          // The front card keeps a centered pivot for its swipe tilt, and a
          // card is promoted only once it rests upright, so the switch never
          // moves it.
          transformOrigin: isFront ? 'center' : 'center bottom',
        },
        style,
      ]}
    >
      <Animated.View
        testID={`challenge-reveal-${card.id}`}
        style={[StyleSheet.absoluteFill, contentStyle]}
      >
        <DeckCardFace card={card} venue={venue} label={label} scale={scale} />
      </Animated.View>
    </Animated.View>
  );
}
const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    alignItems: 'center',
    paddingTop: challengeDeckStage.paddingTop,
  },
  stage: {
    flexShrink: 0,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: { position: 'absolute' },
  card: {
    position: 'absolute',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: challengeStyle.border,
    boxShadow: challengeStyle.shadow,
  },
  actionSpace: {
    flexGrow: 1,
    justifyContent: 'flex-start',
  },
  actions: { flexDirection: 'row', gap: 12, maxWidth: '100%' },
  // The label carries the inset so the buttons split the row 1 : 1.4 by
  // flex alone, 142 and 196 wide on boards A5 and A6.
  button: {
    minHeight: 52,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: {
    paddingHorizontal: 12,
    fontFamily: fontFamilies.semibold,
    fontSize: 16,
    lineHeight: 20,
    textAlign: 'center',
  },
});
