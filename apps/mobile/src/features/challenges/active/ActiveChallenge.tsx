import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  AppState,
  useWindowDimensions,
} from 'react-native';
import { venues } from '@justgo/contracts';
import Svg, { Path } from 'react-native-svg';
import { useNoticeAnchor } from '../../../components/notice/clearance';
import { useTheme } from '../../../platform/appearance/appearance';
import { fontFamilies } from '../../../theme/tokens';
import { useHapticFeedback } from '../../../platform/haptics/haptics';
import { challengeScale } from '../challenge-design';
import type { ChallengeStart } from '../controller';
import { remainingSeconds } from './countdown';
import { TimerRing } from './TimerRing';
import { ActiveChallengeCard } from './ActiveChallengeCard';
// Longer than a typical double-tap interval. With reduced motion the active
// view appears at once, so without it the second tap of a double tap on
// Accept challenge lands on Completed (#562).
export const outcomeArmDelayMs = 500;
export function ActiveChallenge({
  attempt,
  savingVisible = false,
  disabled,
  giveUpDisabled = disabled,
  finish,
}: {
  attempt: Pick<ChallengeStart, 'card' | 'startedAt'>;
  savingVisible?: boolean;
  giveUpDisabled?: boolean;
  disabled: boolean;
  finish: (outcome: 'completed' | 'given_up') => Promise<void>;
}) {
  const { width, fontScale } = useWindowDimensions();
  const { colors } = useTheme();
  const { setAnchor: anchorNotices, onLayout: measureNoticeAnchor } =
    useNoticeAnchor();
  const scale = challengeScale(width);
  const [now, setNow] = useState(Date.now);
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setArmed(true), outcomeArmDelayMs);
    return () => clearTimeout(timer);
  }, []);
  const giveUpBlocked = giveUpDisabled || !armed;
  const completeBlocked = disabled || !armed;
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(Date.now());
    });
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, []);
  const seconds = remainingSeconds(
    attempt.startedAt,
    now,
    attempt.card.durationSeconds,
  );
  useTimeUpFeedback(seconds, attempt.startedAt, attempt.card.durationSeconds);
  // Board AC1N prints minutes without a leading zero, as in 4:32.
  const timer = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  // Board AC1N is drawn at the 1.2 scale cap, so its sizes divide by it.
  const board = scale / 1.2;
  return (
    <View style={styles.active}>
      <Gap name="ring" min={0} max={40 * board} />
      <TimerRing
        size={Math.min(
          Math.min(width, 384) - 28 * scale,
          236 * board * Math.max(1, fontScale),
        )}
        progress={seconds / attempt.card.durationSeconds}
      >
        <Text
          style={[
            styles.timerText,
            {
              color: colors.text,
              fontSize: 54 * board,
              // Board AC1N sets the time at line height 1. The taller line
              // keeps native glyphs unclipped, and the margins give the
              // layout back the board's 54pt box.
              lineHeight: 60 * board,
              marginVertical: -3 * board,
            },
          ]}
          accessibilityLabel={
            seconds
              ? `${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds remaining`
              : "Time's up. Give it a go."
          }
        >
          {timer}
        </Text>
        <Text style={[styles.timerCaption, { color: colors.timerRingLabel }]}>
          {seconds ? 'Time remaining' : "Time's up. Give it a go."}
        </Text>
      </TimerRing>
      <Gap name="card" min={12} max={20 * board} />
      <ActiveChallengeCard
        card={attempt.card}
        venue={attempt.card.venue}
        label={venues.find((v) => v.id === attempt.card.venue)!.label}
        board={board}
      />
      <Gap name="outcomes" min={34} max={130 * board} />
      <View
        ref={anchorNotices}
        onLayout={measureNoticeAnchor}
        style={[
          styles.outcomes,
          { flexWrap: fontScale > 1.4 ? 'wrap' : 'nowrap' },
        ]}
        testID="active-outcomes"
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Give up"
          accessibilityState={{ disabled: giveUpBlocked }}
          disabled={giveUpBlocked}
          onPress={() => void finish('given_up')}
          style={[
            styles.outcomeTarget,
            {
              // Board AC1N writes flex 1 : 1.4, which its browser lays out
              // at 142 : 196 because the Give up border keeps its 3pt.
              flex: fontScale > 1.4 ? undefined : 142,
              width: fontScale > 1.4 ? '100%' : undefined,
            },
          ]}
        >
          <View
            testID="active-give-up-face"
            style={[
              styles.outcome,
              {
                backgroundColor: colors.secondary,
                borderColor: colors.secondaryBorder,
              },
            ]}
          >
            <Svg
              width={18}
              height={18}
              viewBox="0 0 24 24"
              aria-hidden
              testID="active-give-up-icon"
            >
              <Path
                d="M6 6l12 12M18 6L6 18"
                stroke={colors.activeText}
                strokeWidth={2.3}
                strokeLinecap="round"
              />
            </Svg>
            <Text style={[styles.outcomeText, { color: colors.activeText }]}>
              Give up
            </Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={savingVisible ? 'Saving completion' : 'Completed'}
          accessibilityState={{
            disabled: completeBlocked,
            busy: savingVisible,
          }}
          disabled={completeBlocked}
          onPress={() => void finish('completed')}
          style={[
            styles.outcomeTarget,
            {
              flex: fontScale > 1.4 ? undefined : 196,
              width: fontScale > 1.4 ? '100%' : undefined,
            },
          ]}
        >
          <View
            testID="active-completed-face"
            style={[
              styles.outcome,
              {
                backgroundColor: colors.primary,
                // Boards AC1N and AC1NC draw Completed as a fill with no border.
                borderWidth: 0,
                boxShadow: `0 4px 0 ${colors.primaryLip}`,
              },
            ]}
          >
            {savingVisible ? (
              <ActivityIndicator
                color={colors.onPrimary}
                size="small"
                accessible={false}
                testID="completion-submit-spinner"
              />
            ) : (
              <>
                <Svg
                  width={20}
                  height={20}
                  viewBox="0 0 24 24"
                  aria-hidden
                  testID="active-completed-icon"
                >
                  <Path
                    d="M5 12.5l4.5 4.5L19 7.5"
                    stroke={colors.onPrimary}
                    strokeWidth={2.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                </Svg>
                <Text style={[styles.outcomeText, { color: colors.onPrimary }]}>
                  Completed
                </Text>
              </>
            )}
          </View>
        </Pressable>
      </View>
    </View>
  );
}
/**
 * One success tap when the countdown reaches zero while the screen is open, so
 * the phone tells a user who looked away that it is time. Opening an attempt
 * that already ran out, or returning to it long after, stays quiet.
 */
export const timeUpFeedbackWindowMs = 2000;
function useTimeUpFeedback(
  seconds: number,
  startedAt: string,
  durationSeconds: number,
) {
  const feedback = useHapticFeedback();
  const counting = useRef(seconds > 0);
  useEffect(() => {
    if (seconds > 0) {
      counting.current = true;
      return;
    }
    if (!counting.current) return;
    counting.current = false;
    const late = Date.now() - (Date.parse(startedAt) + durationSeconds * 1000);
    if (late < timeUpFeedbackWindowMs) feedback('success');
  }, [seconds, startedAt, durationSeconds, feedback]);
}
/**
 * Board AC1N's space between two parts of the screen. A tall screen opens each
 * gap to the board's size, and a short one closes it to `min` so the outcome
 * buttons stay in view.
 */
function Gap({ name, min, max }: { name: string; min: number; max: number }) {
  return (
    <View
      testID={`active-gap-${name}`}
      style={{ flexGrow: max - min, minHeight: min, maxHeight: max }}
    />
  );
}
const styles = StyleSheet.create({
  active: { flexGrow: 1, alignItems: 'stretch' },
  timerText: {
    fontFamily: fontFamilies.display,
    fontWeight: '700',
    letterSpacing: -1,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  timerCaption: {
    fontFamily: fontFamilies.bold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
    textAlign: 'center',
    // The board's 11pt line box, 10 below the time, from a 14pt line.
    marginTop: 8.5,
    marginBottom: -1.5,
    maxWidth: '80%',
  },
  outcomes: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    width: '100%',
    alignSelf: 'center',
  },
  outcomeTarget: { minHeight: 54, justifyContent: 'center' },
  outcomeText: {
    fontFamily: fontFamilies.semibold,
    fontSize: 16,
    lineHeight: 20,
  },
  outcome: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    minHeight: 54,
    borderRadius: 999,
    borderWidth: 1.5,
  },
});
