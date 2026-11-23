import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useIsFocused, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useDelayedBusy } from '../../lib/useDelayedBusy';
import { venues } from '@justgo/contracts';
import { PrimaryButton } from '../../components/PrimaryButton';
import { typography } from '../../theme/tokens';
import { useTheme } from '../../platform/appearance/appearance';
import {
  progressCalendar,
  progressMetrics,
} from '../../data/activity/progress/progress';
import {
  useActivityState,
  useIdentity,
  useJournal,
  useRuntime,
} from '../../app-support/providers/AppProvider';
import { useWelcomePreparation } from '../../app-support/identity/welcome/welcome-preparation';
import { ChallengeLayout } from './ChallengeLayout';
import { VenueTabs } from './deck/VenueTabs';
import { ChallengeDeck } from './deck/ChallengeDeck';
import { DeckHeader } from './deck/DeckHeader';
import { WeekRow } from './deck/WeekRow';
import { challengeWeek, weekDates } from './deck/week';
import { ActiveChallengeModal } from './active/ActiveChallengeModal';
import { useChallengeActivity } from './active/ChallengeActivityProvider';
import { NativeChallengeHandoff } from './active/NativeChallengeHandoff';
import { challengeDeckStage, challengeScale } from './challenge-design';
/**
 * Reset Home's navigation bookkeeping when the account changes. The activity
 * provider separately scopes the in-memory challenge to the same identity.
 */
export function ChallengeScreen() {
  const identity = useIdentity();
  const owner =
    identity.account?.userId ??
    ('collectionId' in identity && typeof identity.collectionId === 'string'
      ? identity.collectionId
      : null);
  return <ChallengeFlow key={owner ?? 'disconnected'} />;
}
/**
 * Compose the memory-owned deck and active surface with local-save navigation.
 * iOS opens a native active route; Android/web cover the accepted deck. Returning
 * from a completed flow clears its memory state without reopening Success.
 */
function ChallengeFlow() {
  const { width } = useWindowDimensions();
  const scale = challengeScale(width);
  const { colors } = useTheme();
  const { challenges } = useRuntime();
  const { state: activity } = useActivityState();
  const progress = useMemo(() => {
    if (!activity) return { streak: 0, week: null };
    const today = activity.period.today;
    const months = new Set(weekDates(today).map((date) => date.slice(0, 7)));
    const active = new Set(
      [...months].flatMap((month) =>
        progressCalendar(activity, month).days.map((day) => day.date),
      ),
    );
    return {
      streak: progressMetrics(activity).currentStreak,
      week: challengeWeek(today, active),
    };
  }, [activity]);
  const identity = useIdentity();
  const owner =
    identity.account?.userId ??
    ('collectionId' in identity && typeof identity.collectionId === 'string'
      ? identity.collectionId
      : null);
  const repository = useJournal();
  const preparation = useWelcomePreparation();
  const { active, onAction, finish, clear, presentedStart } =
    useChallengeActivity();
  const state = useSyncExternalStore(
    challenges.subscribe,
    challenges.getSnapshot,
    challenges.getSnapshot,
  );
  const focused = useIsFocused();
  const savingVisible = useDelayedBusy(state.saving && focused);
  const [moving, setMoving] = useState(false);
  const successRouteAttemptId = useRef<string | null>(null);
  const wasFocused = useRef(focused);
  const router = useRouter();
  useEffect(() => {
    if (focused && owner && repository?.accountId === owner)
      void challenges.refresh();
  }, [focused, owner, repository, challenges]);
  useEffect(() => {
    if (!focused) {
      wasFocused.current = false;
      if (state.success && Platform.OS !== 'ios') clear();
      return;
    }
    const returnedToScreen = !wasFocused.current;
    wasFocused.current = true;
    if (Platform.OS === 'ios' && returnedToScreen) {
      clear();
      if (state.success) void challenges.dismissSuccess();
      return;
    }
    if (!state.success) return;
    if (successRouteAttemptId.current === state.success.id) {
      // A native back gesture can return here without pressing Continue.
      // Clear the result instead of immediately opening Success again.
      if (returnedToScreen) void challenges.dismissSuccess();
      return;
    }
    successRouteAttemptId.current = state.success.id;
    router.push({
      pathname: '/success',
      params: { attemptId: state.success.id },
    });
  }, [state.success, focused, router, challenges, clear]);
  const queue = state.queues[state.selected];
  const venue = venues.find((v) => v.id === state.selected)!;
  // iOS keeps the departed card while its native active route opens. Changing
  // the key on focus loss remounts a resting deck and flashes that card again.
  const deckIdentity = `${owner}:${venue.id}`;
  return (
    <>
      <ChallengeLayout
        title="Find a challenge"
        fillContent
        header={
          <DeckHeader
            title="Find a challenge"
            streak={progress.streak}
            scale={scale}
          />
        }
      >
        {progress.week && <WeekRow days={progress.week} scale={scale} />}
        <VenueTabs
          selected={state.selected}
          disabled={preparation.active || !!active || moving || state.saving}
          onSelect={(v) => void challenges.select(v)}
        />
        {!active && !!state.error && (
          <View style={[styles.notice, { backgroundColor: colors.card }]}>
            <Text
              accessibilityRole="alert"
              style={[styles.body, { color: colors.cardText }]}
            >
              {state.error}
            </Text>
            <PrimaryButton
              label="Refresh challenges"
              busy={state.loading}
              onPress={() => void challenges.refresh()}
            />
          </View>
        )}
        {!queue ? (
          state.loading ? (
            <View
              style={[
                styles.loading,
                { height: challengeDeckStage.height * scale },
              ]}
            >
              <ActivityIndicator
                accessibilityLabel="Loading challenges"
                size="large"
                color={colors.text}
              />
            </View>
          ) : null
        ) : (
          <ChallengeDeck
            key={
              Platform.OS === 'ios'
                ? `${deckIdentity}:${preparation.attempt}`
                : `${deckIdentity}:${focused}:${preparation.attempt}`
            }
            cards={queue.cards}
            venue={venue.id}
            label={venue.label}
            turn={queue.turn}
            disabled={
              preparation.active || !!active || state.saving || !focused
            }
            covered={!!active}
            onBusyChange={setMoving}
            onAction={onAction}
            onVisualReady={
              preparation.active ? preparation.markReady : undefined
            }
          />
        )}
      </ChallengeLayout>
      {Platform.OS === 'ios' && active && presentedStart !== active && (
        <NativeChallengeHandoff key={active.startedAt} start={active} />
      )}
      {Platform.OS !== 'ios' && active && focused && (
        <ActiveChallengeModal
          start={active}
          error={state.error}
          saving={state.saving}
          completed={!!state.success}
          completionStarted={state.completionStarted}
          savingVisible={savingVisible}
          finish={finish}
        />
      )}
    </>
  );
}
const styles = StyleSheet.create({
  loading: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: challengeDeckStage.paddingTop,
  },
  body: typography.body,
  notice: { gap: 16, padding: 16, borderRadius: 20 },
});
