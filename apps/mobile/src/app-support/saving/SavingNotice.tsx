import { useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExternalLinkButton } from '../../components/ExternalLinkButton';
import {
  NoticeCard,
  NoticePillLabel,
  noticePill,
} from '../../components/notice/NoticeCard';
import { SwipeToClose } from '../../components/notice/SwipeToClose';
import { useNoticeBottom } from '../../components/notice/clearance';
import { useActivityState } from '../providers/AppProvider';
import type { JournalState } from '../../data/activity/model';
import { contactFailureMessage, supportContact } from '../contact';
import {
  actionableOperations,
  savingCardCopy,
  type SavingCardCopy,
} from './presentation';

type NoticeOptions = {
  onNavigate?: ((proceed: () => void) => void) | undefined;
  navigationEnabled?: boolean;
  toastChannel?: string;
};
type Repository = NonNullable<
  ReturnType<typeof useActivityState>['repository']
>;
// Every notice host shares one dismissal per repository, so a sheet does not
// bring back a notice the user closed on the screen beneath it. The dismissal
// watches the store itself, so a failure that resolves and returns inside one
// batched render is still announced again.
const dismissedIssues = new WeakMap<
  Repository,
  { issueKey: string; stop: () => void }
>();
const dismissalListeners = new Set<() => void>();
function subscribeDismissals(listener: () => void) {
  dismissalListeners.add(listener);
  return () => {
    dismissalListeners.delete(listener);
  };
}
function notifyDismissals() {
  for (const listener of dismissalListeners) listener();
}
function isResolved(state: JournalState) {
  return (
    state.hydrationError !== 'unreadable' &&
    !state.warning?.visible &&
    !actionableOperations(state).length
  );
}
/** Whether the saving notice has something to show for this state. */
export function hasSavingProblem(state: JournalState | null) {
  return !!state && !isResolved(state);
}
function forgetDismissal(repository: Repository) {
  const dismissal = dismissedIssues.get(repository);
  if (!dismissal) return;
  dismissal.stop();
  dismissedIssues.delete(repository);
  notifyDismissals();
}
function dismissIssue(repository: Repository, issueKey: string) {
  dismissedIssues.get(repository)?.stop();
  const stop = repository.store.subscribe((state) => {
    // Forget a resolved episode, so a later failure can be announced again.
    if (isResolved(state)) forgetDismissal(repository);
  });
  dismissedIssues.set(repository, { issueKey, stop });
  notifyDismissals();
}

export function SavingNotice(options: NoticeOptions = {}) {
  const { repository, state } = useActivityState();
  if (!state || !repository || isResolved(state)) return null;
  const copy = savingCardCopy(state);
  if (!copy) return null;
  const operations = actionableOperations(state);
  const episode = `${state.hydrationError === 'unreadable' ? 'storage' : ''}:${state.warning?.episode ?? ''}:${operations.map((operation) => `${operation.id}:${operation.state}:${operation.code}`).join(',')}`;
  return (
    <NoticeEpisode
      issueKey={episode}
      {...options}
      repository={repository}
      copy={copy}
      warning={!!state.warning?.visible}
    />
  );
}
// The card stays until its cause is fixed or the user closes it with the ×,
// a sideways swipe or Get help. Closing hides this episode only, so a new
// problem shows the card again.
function NoticeEpisode({
  repository,
  issueKey,
  copy,
  warning,
  onNavigate,
  navigationEnabled = true,
  toastChannel = 'activity',
}: NoticeOptions & {
  repository: Repository;
  issueKey: string;
  copy: SavingCardCopy;
  warning: boolean;
}) {
  const insets = useSafeAreaInsets();
  const bottom = useNoticeBottom();
  const router = useRouter();
  const hidden =
    useSyncExternalStore(
      subscribeDismissals,
      () => dismissedIssues.get(repository)?.issueKey,
    ) === issueKey;
  if (hidden) return null;
  const close = () => dismissIssue(repository, issueKey);
  const action =
    copy.action === 'sign-in' ? (
      navigationEnabled && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sign in"
          hitSlop={4}
          onPress={() => {
            const proceed = () => router.push('/recovery');
            if (onNavigate) onNavigate(proceed);
            else proceed();
          }}
          style={({ pressed }) => [
            noticePill.button,
            pressed && styles.pressed,
          ]}
        >
          <NoticePillLabel>Sign in</NoticePillLabel>
        </Pressable>
      )
    ) : copy.action === 'help' ? (
      <ExternalLinkButton
        label="Get help"
        url={supportContact}
        failureMessage={contactFailureMessage}
        channel={toastChannel}
        style={noticePill.button}
        hitSlop={4}
        onOpened={close}
      >
        <NoticePillLabel>Get help</NoticePillLabel>
      </ExternalLinkButton>
    ) : null;
  return (
    <View
      pointerEvents="box-none"
      testID="saving-notice-overlay"
      style={[
        styles.overlay,
        {
          bottom,
          left: insets.left + 16,
          right: insets.right + 16,
        },
      ]}
    >
      <SwipeToClose onClose={close}>
        <NoticeCard
          testID={warning ? 'saving-risk-banner' : 'saving-problem-notice'}
          icon={copy.icon}
          message={copy.message}
          action={action || undefined}
          onClose={close}
        />
      </SwipeToClose>
    </View>
  );
}
const styles = StyleSheet.create({
  overlay: { position: 'absolute', zIndex: 100 },
  pressed: { opacity: 0.65 },
});
