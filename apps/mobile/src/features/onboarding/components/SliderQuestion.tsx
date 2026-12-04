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

/**
 * The boards' 0–10 slider (s13): a value bubble over a 38×24 peach thumb on
 * an 8pt track, ticks with the chosen value in bold peach, and a caption at
 * each end. The drawn starting value is saved when the screen opens, so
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
      style={styles.slider}
    >
      <View
        {...dragHandlers}
        testID="onboarding-slider-track"
        onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
        style={styles.dragArea}
      >
        <View style={[styles.bubble, { left: offset + thumbWidth / 2 - 22 }]}>
          <ScaledText maxFontSizeMultiplier={1.4} style={styles.bubbleText}>
            {value}
          </ScaledText>
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, { width: offset + thumbWidth / 2 }]} />
        </View>
        <View style={[styles.thumb, { left: offset }]} />
      </View>
      <View style={styles.ticks}>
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

const styles = StyleSheet.create({
  slider: { gap: 12 },
  dragArea: { height: 88, justifyContent: 'flex-end', paddingBottom: 8 },
  bubble: {
    position: 'absolute',
    top: 0,
    width: 44,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: onboardingColors.bubble,
  },
  bubbleText: {
    fontFamily: fontFamilies.bold,
    fontSize: 20,
    color: onboardingColors.text,
  },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: onboardingColors.track,
    overflow: 'hidden',
  },
  fill: { height: 8, backgroundColor: onboardingColors.peach },
  thumb: {
    position: 'absolute',
    bottom: 0,
    width: thumbWidth,
    height: 24,
    borderRadius: 12,
    backgroundColor: onboardingColors.peach,
    boxShadow: `0 3px 0 ${onboardingColors.peachLip}`,
  },
  ticks: { flexDirection: 'row', justifyContent: 'space-between' },
  tick: {
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    color: onboardingColors.muted,
  },
  chosenTick: { fontFamily: fontFamilies.bold, color: onboardingColors.peach },
  captions: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  caption: {
    flex: 1,
    fontFamily: fontFamilies.medium,
    fontSize: 14,
    lineHeight: 19,
    color: onboardingColors.muted,
  },
  captionEnd: { textAlign: 'right' },
});
