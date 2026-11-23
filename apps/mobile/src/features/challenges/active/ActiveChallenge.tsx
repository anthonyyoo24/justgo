import { useEffect, useState } from 'react';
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
import { useTheme } from '../../../platform/appearance/appearance';
import { fontFamilies } from '../../../theme/tokens';
import { challengeScale } from '../challenge-design';
import { ChallengeCard } from '../deck/ChallengeDeck';
import type { ChallengeStart } from '../controller';
import { remainingSeconds } from './countdown';
import { streakLine, type StreakForecast } from './streak';
import { TimerRing } from './TimerRing';
// Longer than a typical double-tap interval. With reduced motion the active
// view appears at once, so without it the second tap of a double tap on
// Accept challenge lands on Completed (#562).
export const outcomeArmDelayMs = 500;
export function ActiveChallenge({
  attempt,
  turn = 0,
  streak = null,
  savingVisible = false,
  disabled,
  giveUpDisabled = disabled,
  finish,
  onArtworkSettled,
  onTextureSettled,
}: {
  attempt: Pick<ChallengeStart, 'card' | 'startedAt'>;
  turn?: number;
  /** What finishing does to the streak, or null while history loads. */
  streak?: StreakForecast | null;
  savingVisible?: boolean;
  giveUpDisabled?: boolean;
  disabled: boolean;
  finish: (outcome: 'completed' | 'given_up') => Promise<void>;
  onArtworkSettled?: (() => void) | undefined;
  onTextureSettled?: (() => void) | undefined;
}) {
  const { width, fontScale } = useWindowDimensions();
  const { colors } = useTheme();
  const scale = challengeScale(width);
  // The next queue arrives before the success route opens. Keep this card's
  // original color instead of briefly applying the next queue's turn.
  const [cardTurn] = useState(turn);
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
  const timer = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  // Board AC1 is drawn at the 1.2 scale cap, so its sizes divide by it.
  const board = scale / 1.2;
  return (
    <View style={styles.active}>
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
              lineHeight: 60 * board,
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
      <ChallengeCard
        card={attempt.card}
        turn={cardTurn}
        onArtworkSettled={onArtworkSettled}
        onTextureSettled={onTextureSettled}
        venue={attempt.card.venue}
        label={venues.find((v) => v.id === attempt.card.venue)!.label}
      />
      {streak && (
        <Text style={[styles.streak, { color: colors.supportingText }]}>
          {streakLine(streak)}
        </Text>
      )}
      <View
        style={[
          styles.outcomes,
          {
            flexWrap: fontScale > 1.4 ? 'wrap' : 'nowrap',
            marginTop: 12 * scale,
          },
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
              flex: fontScale > 1.4 ? undefined : 100,
              width: fontScale > 1.4 ? '100%' : undefined,
            },
          ]}
        >
          <View
            testID="active-give-up-face"
            style={[styles.outcome, { borderColor: colors.outline }]}
          >
            <Svg width={14} height={14} viewBox="0 0 14 14" aria-hidden>
              <Path
                d="M2.5 2.5L11.5 11.5M11.5 2.5L2.5 11.5"
                stroke={colors.text}
                strokeWidth={2.3}
                strokeLinecap="round"
              />
            </Svg>
            <Text style={[styles.outcomeText, { color: colors.text }]}>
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
              flex: fontScale > 1.4 ? undefined : 140,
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
                borderColor: colors.primary,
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
                <Svg width={16} height={14} viewBox="0 0 16 14" aria-hidden>
                  <Path
                    d="M1.75 7L6 11.25L14.25 2.75"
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
const styles = StyleSheet.create({
  active: { gap: 20, alignItems: 'stretch', paddingVertical: 0 },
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
    marginTop: 10,
    maxWidth: '80%',
  },
  streak: {
    fontFamily: fontFamilies.medium,
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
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
    gap: 10,
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    minHeight: 54,
    borderRadius: 999,
    borderWidth: 1.5,
  },
});
