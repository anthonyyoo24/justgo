import { useEffect, useState } from 'react';
import {
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
} from 'react-native';
import { ScaledText } from '../../../components/typography/ScaledText';
import { fontFamilies } from '../../../theme/tokens';
import { questions, type SliderKey } from '../answers';
import { useOnboarding } from '../OnboardingProvider';
import { onboardingColors } from './onboarding-style';

/** Wide enough for 10 inside the board's 16pt padding. */
const bubbleWidth = 52;

/**
 * The boards' 0–10 slider: a value bubble with a pointer over a peach thumb
 * on a track, a tick line and number under each step with the chosen one in
 * peach, and a caption at each end. The drawn starting value is saved when
 * the screen opens, so Continue never waits on a drag. Screen readers adjust
 * it by one step.
 *
 * - The regular size is s13's: an outlined navy bubble over a 38×24 thumb on
 *   an 8pt track.
 * - `compact` is s14's, s18's and s19's: a see-through bubble over a 36×22
 *   thumb on a 6pt track, with smaller ticks, numbers and captions.
 */
export function SliderQuestion({
  answerKey,
  accessibilityLabel,
  compact = false,
}: {
  answerKey: SliderKey;
  /** The question, as a screen reader names the slider. */
  accessibilityLabel: string;
  compact?: boolean;
}) {
  const size = compact ? compactSize : regularSize;
  const thumbWidth = size.thumbWidth;
  const { answers, answer } = useOnboarding();
  const { min, max, initial, captions } = questions[answerKey];
  const saved = answers[answerKey];
  const value = saved ?? initial;

  useEffect(() => {
    if (saved === undefined) answer(answerKey, initial);
  }, [saved, answer, answerKey, initial]);

  const [trackWidth, setTrackWidth] = useState(0);
  const span = Math.max(trackWidth - thumbWidth, 1);
  const set = (next: number) => {
    const clamped = Math.min(max, Math.max(min, Math.round(next)));
    if (clamped !== value) answer(answerKey, clamped);
  };

  // The drag is the bare responder system, so each move reads this render's
  // value and width: where the finger started, and the value it started on.
  const [dragFrom, setDragFrom] = useState<{
    pageX: number;
    value: number;
  } | null>(null);
  const dragHandlers = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (event: GestureResponderEvent) =>
      setDragFrom({ pageX: event.nativeEvent.pageX, value }),
    onResponderMove: (event: GestureResponderEvent) => {
      if (dragFrom)
        set(
          dragFrom.value +
            ((event.nativeEvent.pageX - dragFrom.pageX) / span) * (max - min),
        );
    },
    onResponderRelease: () => setDragFrom(null),
    onResponderTerminate: () => setDragFrom(null),
  };

  const onAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === 'increment') set(value + 1);
    if (event.nativeEvent.actionName === 'decrement') set(value - 1);
  };
  const offset = ((value - min) / (max - min)) * span;
  const ticks = Array.from(
    { length: max - min + 1 },
    (_, index) => min + index,
  );

  // The see-through compact bubble draws its pointer over its face, as the
  // boards do. The solid regular one hides the pointer's upper half.
  const pointer = <View style={[styles.pointer, size.pointer]} />;
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={`From ${captions[0]} to ${captions[1]}`}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={onAction}
    >
      <View
        {...dragHandlers}
        testID="onboarding-slider-track"
        onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
        style={size.dragArea}
      >
        <View style={[styles.track, size.track]}>
          <View
            style={[styles.fill, size.fill, { width: offset + thumbWidth / 2 }]}
          />
        </View>
        <View
          testID="onboarding-slider-thumb"
          style={[styles.thumb, size.thumb, { left: offset }]}
        />
        <View
          style={[
            styles.bubble,
            size.bubble,
            { left: offset + thumbWidth / 2 - bubbleWidth / 2 },
          ]}
        >
          {!compact && pointer}
          <View style={[styles.bubbleFace, size.bubbleFace]}>
            <ScaledText
              maxFontSizeMultiplier={1.4}
              style={[styles.bubbleText, size.bubbleText]}
            >
              {value}
            </ScaledText>
          </View>
          {compact && pointer}
        </View>
      </View>
      <View style={[styles.ticks, size.ticks]}>
        {ticks.map((tick) => (
          <View key={tick} style={styles.tickColumn}>
            <View style={[size.tickLine, tick === value && styles.chosen]} />
          </View>
        ))}
      </View>
      <View style={[styles.ticks, size.ticks, size.numbers]}>
        {ticks.map((tick) => (
          <ScaledText
            key={tick}
            maxFontSizeMultiplier={1.4}
            style={[
              styles.tick,
              size.tick,
              tick === value && styles.chosenTick,
            ]}
          >
            {tick}
          </ScaledText>
        ))}
      </View>
      <View style={[styles.captions, size.captions]}>
        <ScaledText style={[styles.caption, size.caption]}>
          {captions[0]}
        </ScaledText>
        <ScaledText style={[styles.caption, size.caption, styles.captionEnd]}>
          {captions[1]}
        </ScaledText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { position: 'absolute', top: 0, width: bubbleWidth },
  bubbleFace: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pointer: {
    position: 'absolute',
    left: bubbleWidth / 2 - 5,
    width: 10,
    height: 10,
    transform: [{ rotate: '45deg' }],
  },
  bubbleText: {
    fontFamily: fontFamilies.semibold,
    color: onboardingColors.peach,
    fontVariant: ['tabular-nums'],
  },
  track: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: onboardingColors.track,
    overflow: 'hidden',
  },
  fill: { backgroundColor: onboardingColors.peach },
  thumb: { position: 'absolute', backgroundColor: onboardingColors.peach },
  ticks: { flexDirection: 'row', justifyContent: 'space-between' },
  tickColumn: { width: 20, alignItems: 'center' },
  chosen: { backgroundColor: onboardingColors.peach },
  tick: {
    width: 20,
    textAlign: 'center',
    fontFamily: fontFamilies.medium,
    color: onboardingColors.muted,
    fontVariant: ['tabular-nums'],
  },
  chosenTick: { fontFamily: fontFamilies.bold, color: onboardingColors.peach },
  captions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 24,
  },
  caption: {
    maxWidth: 140,
    fontFamily: fontFamilies.medium,
    color: onboardingColors.muted,
  },
  captionEnd: { textAlign: 'right' },
});

// s13's slider box: bubble at 0, thumb at 54, track at 62, tick lines at 94,
// numbers at 114 and captions at 160.
const regularSize = {
  thumbWidth: 38,
  ...StyleSheet.create({
    dragArea: { height: 78 },
    bubble: { height: 36 },
    bubbleFace: {
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: onboardingColors.backBorder,
      backgroundColor: onboardingColors.bubble,
    },
    pointer: {
      bottom: -5.5,
      backgroundColor: onboardingColors.bubble,
      borderRightWidth: 1.5,
      borderBottomWidth: 1.5,
      borderColor: onboardingColors.backBorder,
    },
    bubbleText: { fontSize: 15 },
    track: { top: 62, height: 8, borderRadius: 4 },
    fill: { height: 8 },
    thumb: {
      top: 54,
      width: 38,
      height: 24,
      borderRadius: 12,
      boxShadow: `0 3px 0 ${onboardingColors.peachLip}`,
    },
    ticks: { marginTop: 16, paddingHorizontal: 10 },
    tickLine: {
      width: 2,
      height: 11,
      borderRadius: 1,
      backgroundColor: onboardingColors.emptyCheck,
    },
    numbers: { marginTop: 9 },
    tick: { fontSize: 14, lineHeight: 17 },
    captions: { marginTop: 29 },
    caption: { fontSize: 15.5, lineHeight: 21 },
  }),
};

// s14's, s18's and s19's slider box: bubble at 0, thumb at 44, track at 52,
// tick lines at 78, numbers at 94 and captions at 128.
const compactSize = {
  thumbWidth: 36,
  ...StyleSheet.create({
    dragArea: { height: 78 },
    bubble: { height: 30 },
    bubbleFace: {
      borderRadius: 9,
      borderWidth: 1.5,
      borderColor: onboardingColors.rowBorder,
      backgroundColor: onboardingColors.rowFill,
    },
    pointer: {
      bottom: -6,
      backgroundColor: onboardingColors.rowFill,
      borderRightWidth: 1.5,
      borderBottomWidth: 1.5,
      borderColor: onboardingColors.rowBorder,
    },
    bubbleText: { fontSize: 13 },
    track: { top: 52, height: 6, borderRadius: 3 },
    fill: { height: 6 },
    thumb: {
      top: 44,
      width: 36,
      height: 22,
      borderRadius: 11,
      boxShadow: `0 2px 0 ${onboardingColors.peachLip}`,
    },
    ticks: { marginTop: 0, paddingHorizontal: 8 },
    tickLine: {
      width: 1.5,
      height: 9,
      borderRadius: 1,
      backgroundColor: onboardingColors.emptyCheck,
    },
    numbers: { marginTop: 7 },
    tick: { fontSize: 13, lineHeight: 13 },
    captions: { marginTop: 21 },
    caption: { fontSize: 14.5, lineHeight: 19 },
  }),
};
