import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import type { Venue } from '@justgo/contracts';
import { VenueIcon } from '../../../components/VenueIcon';
import { ScaledText as Text } from '../../../components/typography/ScaledText';
import { useHapticFeedback } from '../../../platform/haptics/haptics';
import { useReduceMotion } from '../../../platform/motion/motion';
import { useTheme } from '../../../platform/appearance/appearance';
import { fontFamilies } from '../../../theme/tokens';
import { useNoticeAnchor } from '../../../components/notice/clearance';
import {
  openerMotion,
  openerRest,
  pastSkipLine,
  releaseExit,
  swipedUp,
} from './opener-motion';

export type DeckCard = { id: string; text: string };

const heart =
  'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z';
const chevron = 'm6 9 6 6 6-6';
const easeOut = Easing.bezier(0.22, 1, 0.36, 1);
const easeIn = Easing.bezier(0.5, 0, 0.75, 0);
// Starts at `releaseSlope` times its average speed (see `releaseExit`).
const releaseEase = Easing.out(Easing.quad);
const accept = 'Double tap to accept';
const skip = 'Swipe up to skip';

/**
 * One opener on the page (W1S1LF, W1S1LFC): the place pill, the opener in the
 * display serif and the two gestures under it. A double tap accepts and a
 * swipe up skips. VoiceOver gets both as actions on the opener, and the
 * gesture rows are buttons for a keyboard or pointer.
 *
 * The queue settles one action at a time. An accepted opener stays gone while
 * the active surface covers the page, an unconfirmed action brings the same
 * opener back, and a second action waits for the first to settle.
 */
export function OpenerStage({
  cards,
  venue,
  label,
  turn,
  disabled = false,
  covered = false,
  paused = false,
  showing = true,
  onBusyChange,
  onAction,
  onCommit,
  onChangePlace,
  onVisualReady,
}: {
  cards: readonly DeckCard[];
  venue: Venue;
  label: string;
  turn: number;
  disabled?: boolean;
  covered?: boolean;
  /**
   * The place sheet covers the stage. Its gestures stop, which also drops a
   * pill tap the double tap would otherwise count as its first tap.
   */
  paused?: boolean;
  /** Whether the stage is the screen on top, so notices clear its gestures. */
  showing?: boolean;
  onBusyChange?: (busy: boolean) => void;
  // Resolve with the authoritative queue version, even when it did not advance.
  onAction: (direction: -1 | 1) => Promise<number | void>;
  /** Runs as an action starts, before the opener's exit, for its tap. */
  onCommit?: (direction: -1 | 1) => void;
  onChangePlace: () => void;
  onVisualReady?: (() => void) | undefined;
}) {
  const { colors } = useTheme();
  const reduced = useReduceMotion();
  const { setAnchor: anchorNotices, onLayout: measureNoticeAnchor } =
    useNoticeAnchor(showing && !covered);
  const lift = useSharedValue(0);
  const fade = useSharedValue(1);
  const grow = useSharedValue(1);
  const locked = useSharedValue(false);
  // Whether the drag is past the line where letting go skips.
  const armed = useSharedValue(false);
  const feedback = useHapticFeedback();
  const tick = () => feedback('selection');
  // Exits are numbered so the action waits for its own exit, whichever
  // thread started it and whichever thread hears of it first.
  const exits = useSharedValue(0);
  const exitsDone = useRef(0);
  const waiting = useRef<{ id: number; resolve: () => void } | null>(null);
  const busy = useRef(false),
    alive = useRef(true);
  const [working, setWorking] = useState(false);
  const [settlement, setSettlement] = useState<{
    from: number;
    to: number;
    direction: -1 | 1;
  } | null>(null);
  const card = cards[0];
  const idle = !disabled && !working && !!card;
  const visualReported = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      cancelAnimation(lift);
      cancelAnimation(fade);
      cancelAnimation(grow);
      onBusyChange?.(false);
    };
  }, [lift, fade, grow, onBusyChange]);

  useEffect(() => {
    if (!reduced) return;
    cancelAnimation(lift);
    cancelAnimation(fade);
    cancelAnimation(grow);
  }, [reduced, lift, fade, grow]);

  // Rebase only after React has committed the queue the action acknowledged,
  // so the old opener never shows again for a frame before the new text.
  useLayoutEffect(() => {
    // Acceptance does not advance the queue. Keep its opener gone while the
    // opaque active surface opens, instead of bringing it back underneath.
    if (covered) return;
    const rest = () => {
      lift.set(openerRest.lift);
      fade.set(openerRest.fade);
      grow.set(openerRest.grow);
    };
    if (!busy.current) {
      rest();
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
    if (reduced) {
      rest();
      unlock();
      return;
    }
    const restored = turn === settlement.from;
    if (!restored && settlement.direction === 1) {
      // The active surface covered the accept; the next opener is already
      // in place when it closes.
      rest();
      unlock();
      return;
    }
    // A skip brings the next opener up from below. An unconfirmed action
    // brings the same opener back from where it left.
    if (!restored) lift.set(openerMotion.enterFrom);
    grow.set(withTiming(openerRest.grow, { duration: openerMotion.enter }));
    lift.set(
      withTiming(openerRest.lift, {
        duration: openerMotion.enter,
        easing: easeOut,
      }),
    );
    fade.set(
      withTiming(
        openerRest.fade,
        { duration: openerMotion.enter, easing: easeOut },
        (done) => {
          if (done) scheduleOnRN(unlock);
        },
      ),
    );
  }, [
    turn,
    settlement,
    covered,
    reduced,
    lift,
    fade,
    grow,
    locked,
    onBusyChange,
  ]);

  function exitFinished(id: number) {
    exitsDone.current = Math.max(exitsDone.current, id);
    const wait = waiting.current;
    if (wait && wait.id <= id) {
      waiting.current = null;
      wait.resolve();
    }
  }

  // Starts an opener's exit and returns its number. A released swipe calls
  // this on the UI thread in the frame the finger lifts, so the opener keeps
  // moving from where it was let go instead of waiting for JavaScript.
  const leave = (
    direction: -1 | 1,
    release?: { to: number; duration: number },
  ) => {
    'worklet';
    const id = exits.get() + 1;
    exits.set(id);
    const timing = release
      ? { duration: release.duration, easing: releaseEase }
      : { duration: openerMotion.leave, easing: easeIn };
    if (direction === 1) grow.set(withTiming(openerMotion.acceptGrow, timing));
    else lift.set(withTiming(release?.to ?? openerMotion.skipTo, timing));
    fade.set(
      withTiming(0, timing, () => {
        // Reduced Motion can cancel an exit in flight. Finish its wait so
        // the action still finishes; unmount is fenced below.
        scheduleOnRN(exitFinished, id);
      }),
    );
    return id;
  };

  // `started` is the number of an exit the swipe already began, or 0.
  async function commit(direction: -1 | 1, started = 0) {
    if (busy.current) return;
    if (disabled || !cards.length) {
      locked.set(false);
      if (started) settle();
      return;
    }
    onCommit?.(direction);
    busy.current = true;
    locked.set(true);
    setWorking(true);
    onBusyChange?.(true);
    const from = turn;
    await new Promise<void>((resolve) => {
      if (reduced && !started) {
        resolve();
        return;
      }
      const id = started || leave(direction);
      if (exitsDone.current >= id) resolve();
      else waiting.current = { id, resolve };
    });
    if (!alive.current) return;
    let to = from;
    try {
      to = (await onAction(direction)) ?? from;
    } finally {
      if (alive.current) setSettlement({ from, to, direction });
    }
  }

  const settle = () => {
    'worklet';
    if (locked.get()) return;
    lift.set(
      reduced
        ? openerRest.lift
        : withTiming(openerRest.lift, { duration: openerMotion.settle }),
    );
    fade.set(
      reduced
        ? openerRest.fade
        : withTiming(openerRest.fade, { duration: openerMotion.settle }),
    );
  };
  const swipe = usePanGesture({
    enabled: idle && !paused,
    activeOffsetY: [-12, 12],
    failOffsetX: [-24, 24],
    onUpdate: (event) => {
      if (locked.get()) return;
      // Tick as the drag crosses the line where letting go skips, and again
      // if it is pulled back under it.
      const past = pastSkipLine(event.translationY);
      if (past !== armed.get()) {
        armed.set(past);
        scheduleOnRN(tick);
      }
      if (reduced) return;
      // The opener follows the finger up and resists a pull down.
      const y =
        event.translationY < 0 ? event.translationY : event.translationY * 0.2;
      lift.set(y);
      fade.set(Math.max(0.2, 1 + y / openerMotion.fadeDistance));
    },
    onDeactivate: (event) => {
      if (locked.get()) return;
      if (!event.canceled && swipedUp(event.translationY, event.velocityY)) {
        locked.set(true);
        const started = reduced
          ? 0
          : leave(-1, releaseExit(event.translationY, event.velocityY));
        scheduleOnRN(commit, -1, started);
      } else settle();
    },
    onFinalize: (event) => {
      armed.set(false);
      if (event.canceled) settle();
    },
  });
  const doubleTap = useTapGesture({
    enabled: idle && !paused,
    numberOfTaps: 2,
    onDeactivate: (event) => {
      if (event.canceled || locked.get()) return;
      locked.set(true);
      scheduleOnRN(commit, 1, 0);
    },
  });
  const gestures = useCompetingGestures(swipe, doubleTap);
  const motion = useAnimatedStyle(() => ({
    opacity: reduced ? 1 : fade.get(),
    transform: [
      { translateY: reduced ? 0 : lift.get() },
      { scale: reduced ? 1 : grow.get() },
    ],
  }));

  return (
    <GestureDetector gesture={gestures}>
      <View testID="opener-stage" collapsable={false} style={styles.stage}>
        {card && (
          <Animated.View
            key={card.id}
            testID="opener"
            role="article"
            aria-label={`${label} opener`}
            onLayout={
              onVisualReady
                ? ({ nativeEvent: { layout } }) => {
                    if (visualReported.current) return;
                    if (layout.width > 0 && layout.height > 0) {
                      visualReported.current = true;
                      onVisualReady();
                    }
                  }
                : undefined
            }
            style={[styles.opener, motion]}
          >
            <Pressable
              testID="opener-place"
              accessibilityRole="button"
              accessibilityLabel={`Place: ${label}. Change place`}
              disabled={disabled || working}
              accessibilityState={{ disabled: disabled || working }}
              onPress={onChangePlace}
              style={[styles.place, { borderColor: colors.openers.pillBorder }]}
            >
              <VenueIcon
                venue={venue}
                size={15}
                color={colors.openers.foreground}
                strokeWidth={1.6}
              />
              <Text
                maxFontSizeMultiplier={1.3}
                style={[
                  styles.placeLabel,
                  { color: colors.openers.foreground },
                ]}
              >
                {label}
              </Text>
              <Svg width={15} height={15} viewBox="0 0 24 24" aria-hidden>
                <Path
                  d={chevron}
                  fill="none"
                  stroke={colors.openers.foreground}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </Pressable>
            <Text
              testID="opener-text"
              // Journeys read which opener is showing from its id.
              nativeID={`opener-${card.id}`}
              selectable={false}
              accessible
              accessibilityLabel={card.text}
              accessibilityActions={[
                { name: 'activate', label: accept },
                { name: 'skip', label: skip },
              ]}
              onAccessibilityAction={({ nativeEvent }) => {
                if (!idle) return;
                if (nativeEvent.actionName === 'activate') void commit(1);
                if (nativeEvent.actionName === 'skip') void commit(-1);
              }}
              maxFontSizeMultiplier={1.4}
              style={[styles.text, { color: colors.openers.foreground }]}
            >
              {card.text}
            </Text>
          </Animated.View>
        )}
        <View
          ref={anchorNotices}
          onLayout={measureNoticeAnchor}
          role="list"
          aria-label="Gestures"
          style={styles.gestures}
        >
          <GestureRow
            label={accept}
            icon={heart}
            color={colors.openers.foreground}
            gap={8}
            disabled={!idle}
            onPress={() => void commit(1)}
          />
          <GestureRow
            label={skip}
            icon={['M12 20V5', 'm6 11 6-6 6 6']}
            color={colors.openers.foreground}
            gap={5}
            disabled={!idle}
            onPress={() => void commit(-1)}
          />
        </View>
      </View>
    </GestureDetector>
  );
}

function GestureRow({
  label,
  icon,
  color,
  gap,
  disabled,
  onPress,
}: {
  label: string;
  icon: string | readonly string[];
  color: string;
  gap: number;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <View role="listitem">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={[styles.gesture, { gap }]}
      >
        <Svg width={20} height={20} viewBox="0 0 24 24" aria-hidden>
          {(typeof icon === 'string' ? [icon] : icon).map((d) => (
            <Path
              key={d}
              d={d}
              fill="none"
              stroke={color}
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </Svg>
        <Text
          maxFontSizeMultiplier={1.3}
          selectable={false}
          style={[styles.gestureLabel, { color }]}
        >
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1 },
  // The boards center the opener in a 480pt column 30 from each edge, 26
  // below the header row.
  opener: {
    flex: 1,
    marginTop: 26,
    marginHorizontal: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 36,
    paddingLeft: 13,
    paddingRight: 14,
    marginBottom: 22,
    borderWidth: 1.5,
    borderRadius: 999,
  },
  placeLabel: { fontFamily: fontFamilies.medium, fontSize: 14, lineHeight: 17 },
  text: {
    fontFamily: fontFamilies.display,
    fontSize: 29,
    lineHeight: 29 * 1.42,
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  // The gestures sit 26 under the opener's column, 12 apart.
  gestures: { marginTop: 26, alignItems: 'center', gap: 12 },
  gesture: { flexDirection: 'row', alignItems: 'center' },
  gestureLabel: {
    fontFamily: fontFamilies.medium,
    fontSize: 15,
    lineHeight: 15 * 1.3,
  },
});
