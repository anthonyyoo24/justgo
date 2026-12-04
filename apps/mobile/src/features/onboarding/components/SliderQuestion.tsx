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

const thumbWidth = 38;
/** Wide enough for 10 inside the board's 16pt padding. */
const bubbleWidth = 52;

/**
 * The boards' 0–10 slider (s13): an outlined value bubble with a pointer over
 * a 38×24 peach thumb on an 8pt track, a tick line and number under each step
 * with the chosen one in peach, and a caption at each end. The drawn starting value is saved when the screen opens, so
 * Continue never waits on a drag. Screen readers adjust it by one step.
 */
export function SliderQuestion({
  answerKey,
  accessibilityLabel,
}: {
  answerKey: SliderKey;
  /** The question, as a screen reader names the slider. */
  accessibilityLabel: string;
}) {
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

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={`From ${captions[0]} to ${captions[1]}`}
      accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={onAction}
    >
      <View
        {...dragHandlers}
        testID="onboarding-slider-track"
        onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
        style={styles.dragArea}
      >
        <View style={styles.track}>
          <View style={[styles.fill, { width: offset + thumbWidth / 2 }]} />
        </View>
        <View style={[styles.thumb, { left: offset }]} />
        <View
          style={[
            styles.bubble,
            { left: offset + thumbWidth / 2 - bubbleWidth / 2 },
          ]}
        >
          <View style={styles.pointer} />
          <View style={styles.bubbleFace}>
            <ScaledText maxFontSizeMultiplier={1.4} style={styles.bubbleText}>
              {value}
            </ScaledText>
          </View>
        </View>
      </View>
      <View style={styles.ticks}>
        {ticks.map((tick) => (
          <View key={tick} style={styles.tickColumn}>
            <View style={[styles.tickLine, tick === value && styles.chosen]} />
          </View>
        ))}
      </View>
      <View style={[styles.ticks, styles.numbers]}>
        {ticks.map((tick) => (
          <ScaledText
            key={tick}
            maxFontSizeMultiplier={1.4}
            style={[styles.tick, tick === value && styles.chosenTick]}
          >
            {tick}
          </ScaledText>
        ))}
      </View>
      <View style={styles.captions}>
        <ScaledText style={styles.caption}>{captions[0]}</ScaledText>
        <ScaledText style={[styles.caption, styles.captionEnd]}>
          {captions[1]}
        </ScaledText>
      </View>
    </View>
  );
}

// s13's slider box: bubble at 0, thumb at 54, track at 62, tick lines at 94,
// numbers at 114 and captions at 160.
const styles = StyleSheet.create({
  dragArea: { height: 78 },
  bubble: { position: 'absolute', top: 0, width: bubbleWidth, height: 36 },
  bubbleFace: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: onboardingColors.backBorder,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: onboardingColors.bubble,
  },
  // The pointer sits under the face, so only its lower half shows.
  pointer: {
    position: 'absolute',
    left: bubbleWidth / 2 - 5,
    bottom: -5.5,
    width: 10,
    height: 10,
    transform: [{ rotate: '45deg' }],
    backgroundColor: onboardingColors.bubble,
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: onboardingColors.backBorder,
  },
  bubbleText: {
    fontFamily: fontFamilies.semibold,
    fontSize: 15,
    color: onboardingColors.peach,
    fontVariant: ['tabular-nums'],
  },
  track: {
    position: 'absolute',
    top: 62,
    left: 0,
    right: 0,
    height: 8,
    borderRadius: 4,
    backgroundColor: onboardingColors.track,
    overflow: 'hidden',
  },
  fill: { height: 8, backgroundColor: onboardingColors.peach },
  thumb: {
    position: 'absolute',
    top: 54,
    width: thumbWidth,
    height: 24,
    borderRadius: 12,
    backgroundColor: onboardingColors.peach,
    boxShadow: `0 3px 0 ${onboardingColors.peachLip}`,
  },
  ticks: {
    marginTop: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
  },
  numbers: { marginTop: 9 },
  tickColumn: { width: 20, alignItems: 'center' },
  tickLine: {
    width: 2,
    height: 11,
    borderRadius: 1,
    backgroundColor: onboardingColors.emptyCheck,
  },
  chosen: { backgroundColor: onboardingColors.peach },
  tick: {
    width: 20,
    textAlign: 'center',
    fontFamily: fontFamilies.medium,
    fontSize: 14,
    lineHeight: 17,
    color: onboardingColors.muted,
    fontVariant: ['tabular-nums'],
  },
  chosenTick: { fontFamily: fontFamilies.bold, color: onboardingColors.peach },
  captions: {
    marginTop: 29,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 24,
  },
  caption: {
    maxWidth: 140,
    fontFamily: fontFamilies.medium,
    fontSize: 15.5,
    lineHeight: 21,
    color: onboardingColors.muted,
  },
  captionEnd: { textAlign: 'right' },
});
