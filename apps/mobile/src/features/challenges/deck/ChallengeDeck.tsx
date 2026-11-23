import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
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
import { useTheme } from '../../../platform/appearance/appearance';
import Svg, { Path } from 'react-native-svg';
import {
  colors,
  fontFamilies,
  challengeStyle,
  type ChallengeCardTheme,
} from '../../../theme/tokens';
import {
  cardColor,
  cardVisual,
  deckMotion,
  restingMotion,
  swipeDirection,
  type DeckMotion,
} from './deck-model';
import { VenueArt, PaperTexture, LowerFlourish } from './VenueArt';
import { DeckCardFace } from './DeckCardFace';
import {
  challengeScale,
  challengeDeckStage,
  panelOutline,
} from '../challenge-design';

export type DeckCard = { id: string; text: string };
const cardThemes = challengeStyle.cards;
// A queue advances within one frame; only the copy panel changes with its text.
const cardFrame = (scale: number) => ({
  width: 220 * scale,
  height: 273 * scale,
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
}) {
  const { width } = useWindowDimensions();
  const scale = challengeScale(width);
  const { colors: theme } = useTheme();
  const motion = useSharedValue(restingMotion(turn));
  const locked = useSharedValue(false);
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
      if (!locked.get() && !reduced) {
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
              marginBottom: 17 * scale + 8,
            },
          ]}
        >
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
                        borderColor: theme.outline,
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
          borderRadius: 22 * scale,
          boxShadow: isFront
            ? `0px 18px 40px ${theme.cardShadow}`
            : `-4px 6px 14px ${theme.cardShadow}`,
          zIndex: 4 - index,
          pointerEvents: isFront ? 'auto' : 'none',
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
function CardContent({
  card,
  venue,
  label,
  scale,
  theme,
  onArtworkSettled,
}: {
  card: DeckCard;
  venue: string;
  label: string;
  scale: number;
  theme: ChallengeCardTheme;
  onArtworkSettled?: (() => void) | undefined;
}) {
  return (
    <View
      testID={`challenge-face-${card.id}`}
      style={[
        styles.face,
        {
          paddingHorizontal: 16 * scale,
          paddingTop: 23 * scale,
          paddingBottom: 13 * scale,
          gap: 5 * scale,
        },
      ]}
    >
      <Svg
        testID={`challenge-flourish-${card.id}`}
        aria-hidden
        style={{ position: 'absolute', right: 14 * scale, top: 14 * scale }}
        width={34 * scale}
        height={24 * scale}
        viewBox="0 0 34 24"
      >
        <Path
          d="M2 21C6 13 17 15 23 8C29 0 17 -3 17 6C17 14 26 19 33 14"
          fill="none"
          stroke={colors.ink}
          strokeWidth={1.05}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      <Text
        style={[styles.venue, { fontSize: 10 * scale, lineHeight: 14 * scale }]}
      >
        {label.toUpperCase()}
      </Text>
      <VenueArt
        venue={venue}
        scale={scale}
        background={theme.artwork}
        onSettled={onArtworkSettled}
      />
      <View style={styles.copyRegion}>
        <ScrollView
          testID={`challenge-copy-scroll-${card.id}`}
          style={styles.copyScroll}
          contentContainerStyle={styles.copyContent}
          bounces={false}
          nestedScrollEnabled
        >
          <View testID="challenge-copy-panel" style={styles.textPanel}>
            {/* A Yoga-sized viewport keeps percentage SVG dimensions tied to
                this intrinsic panel on iOS as well as web. */}
            <View
              aria-hidden
              style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}
            >
              <Svg
                width="100%"
                height="100%"
                viewBox="0 0 188 106"
                preserveAspectRatio="none"
              >
                <Path
                  testID={`challenge-panel-fill-${card.id}`}
                  d={panelOutline}
                  fill={theme.accent}
                />
              </Svg>
            </View>
            <Text
              style={[
                styles.challenge,
                {
                  fontSize: 20 * scale,
                  lineHeight: 23 * scale,
                  padding: 10 * scale,
                },
              ]}
            >
              {card.text}
            </Text>
          </View>
        </ScrollView>
      </View>
      <LowerFlourish scale={scale} />
    </View>
  );
}
export function ChallengeCard({
  card,
  venue,
  label,
  turn = 0,
  onArtworkSettled,
  onTextureSettled,
}: {
  card: DeckCard;
  venue: string;
  label: string;
  turn?: number;
  onArtworkSettled?: (() => void) | undefined;
  onTextureSettled?: (() => void) | undefined;
}) {
  const { width } = useWindowDimensions();
  const scale = challengeScale(width);
  const theme = cardThemes[cardColor(turn, 0)]!;
  return (
    <View
      testID="challenge-card"
      style={[
        styles.card,
        cardFrame(scale),
        {
          position: 'relative',
          alignSelf: 'center',
          backgroundColor: theme.surface,
        },
      ]}
    >
      <PaperTexture onSettled={onTextureSettled} />
      <CardContent
        card={card}
        venue={venue}
        label={label}
        scale={scale}
        theme={theme}
        onArtworkSettled={onArtworkSettled}
      />
    </View>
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
  card: {
    position: 'absolute',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: challengeStyle.border,
    boxShadow: challengeStyle.shadow,
  },
  // Front, queued and active cards all use the same full-frame coordinates.
  face: { ...StyleSheet.absoluteFill, alignItems: 'center' },
  copyRegion: {
    flex: 1,
    minHeight: 0,
    width: '100%',
    justifyContent: 'center',
  },
  copyScroll: { flexGrow: 0, maxHeight: '100%', width: '100%' },
  copyContent: { alignItems: 'center' },
  venue: {
    fontFamily: fontFamilies.medium,
    letterSpacing: 1.6,
    color: colors.ink,
    textAlign: 'center',
  },
  textPanel: {
    justifyContent: 'center',
    maxWidth: '100%',
  },
  challenge: {
    fontFamily: fontFamilies.display,
    fontWeight: '400',
    letterSpacing: -0.3,
    textAlign: 'center',
    color: colors.ink,
  },
  actionSpace: {
    flexGrow: 1,
    justifyContent: 'flex-start',
  },
  actions: { flexDirection: 'row', gap: 12, maxWidth: '100%' },
  button: {
    minHeight: 52,
    borderRadius: 999,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: {
    fontFamily: fontFamilies.semibold,
    fontSize: 16,
    lineHeight: 20,
    textAlign: 'center',
  },
});
