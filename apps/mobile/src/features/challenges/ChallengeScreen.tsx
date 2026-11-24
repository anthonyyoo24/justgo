import {
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useIsFocused, useRouter } from 'expo-router';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDelayedBusy } from '../../lib/useDelayedBusy';
import { venues } from '@justgo/contracts';
import { Ground } from '../../components/Ground';
import { useTheme } from '../../platform/appearance/appearance';
import {
  useIdentity,
  useJournal,
  useRuntime,
} from '../../app-support/providers/AppProvider';
import { useWelcomePreparation } from '../../app-support/identity/welcome/welcome-preparation';
import { OpenersHeader } from './deck/OpenersHeader';
import { OpenerStage } from './deck/OpenerStage';
import { VenueSheet } from './deck/VenueSheet';
import { useDeckProgress } from './deck/useDeckProgress';
import { ActiveChallengeModal } from './active/ActiveChallengeModal';
import { useChallengeActivity } from './active/ChallengeActivityProvider';
import { NativeChallengeHandoff } from './active/NativeChallengeHandoff';
/**
 * Reset the Openers page's navigation bookkeeping when the account changes. The activity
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
 * Compose the memory-owned openers and active surface with local-save
 * navigation. iOS opens a native active route; Android/web cover the accepted
 * opener. Returning from a completed flow clears its memory state without
 * reopening Success. The catalog ships in the app, so the page has no loading
 * or error state of its own.
 */
function ChallengeFlow() {
  const { challenges } = useRuntime();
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
  const [placing, setPlacing] = useState(false);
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
  // iOS keeps the departed opener while its native active route opens.
  // Changing the key on focus loss remounts a resting page and flashes it.
  const deckIdentity = `${owner}:${venue.id}`;
  const progress = useDeckProgress();
  const { colors } = useTheme();
  // A tab screen keeps the bar's space clear at its bottom; elsewhere it is 0.
  const tabBarSpace = useContext(BottomTabBarHeightContext) ?? 0;
  const busy = preparation.active || !!active || state.saving || !focused;
  return (
    <>
      <SafeAreaView
        testID="openers-screen"
        edges={['top', 'left', 'right']}
        style={[styles.safe, { backgroundColor: colors.background }]}
      >
        <Ground bloom="openers" />
        <View
          style={[styles.page, { paddingBottom: openersBottom + tabBarSpace }]}
        >
          <OpenersHeader
            streak={progress.streak}
            onStreak={() => router.navigate('/progress')}
          />
          <OpenerStage
            key={
              Platform.OS === 'ios'
                ? `${deckIdentity}:${preparation.attempt}`
                : `${deckIdentity}:${focused}:${preparation.attempt}`
            }
            cards={queue?.cards ?? []}
            venue={venue.id}
            label={venue.label}
            turn={queue?.turn ?? 0}
            disabled={busy}
            covered={!!active}
            onBusyChange={setMoving}
            onAction={onAction}
            onChangePlace={() => {
              if (!busy && !moving) setPlacing(true);
            }}
            onVisualReady={
              preparation.active ? preparation.markReady : undefined
            }
          />
        </View>
      </SafeAreaView>
      {placing && (
        <VenueSheet
          selected={state.selected}
          onSelect={(v) => void challenges.select(v)}
          onClose={() => setPlacing(false)}
        />
      )}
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
// The boards keep 62 between the gestures and the floating tab bar.
const openersBottom = 62;
const styles = StyleSheet.create({
  safe: { flex: 1 },
  // The boards set the header row 8 below the status bar.
  page: { flex: 1, paddingTop: 8 },
});
