import { useEffect, useRef, type PropsWithChildren } from 'react';
import { View } from 'react-native';
import { useActivityState, useRuntime } from '../providers/AppProvider';
import {
  ToastHost,
  dismissActivityToasts,
  showRecoveryToast,
} from '../../platform/toast/Toast';
import { useHapticFeedback } from '../../platform/haptics/haptics';
import { SavingNotice, hasSavingProblem } from './SavingNotice';

// Modal surfaces render their own notice/host above native presentation. Only
// the app shell observes recovery sequences, so a sheet cannot duplicate toasts.
export function SavingSheetSurface({
  onLeave,
  navigationEnabled = true,
  toastHostEnabled = true,
}: {
  onLeave?: (proceed: () => void) => void;
  navigationEnabled?: boolean;
  toastHostEnabled?: boolean;
}) {
  const { activity } = useRuntime();
  useEffect(() => {
    // A prepared native cover mirrors the notice while its destination owns
    // the channel. Removing that cover must not release the destination host.
    if (!toastHostEnabled) return;
    activity.setToastChannel('activity-sheet');
    return () => {
      activity.setToastChannel('activity');
    };
  }, [activity, toastHostEnabled]);
  return (
    <>
      <SavingNotice
        onNavigate={onLeave}
        navigationEnabled={navigationEnabled}
        toastChannel="activity-sheet"
      />
      {toastHostEnabled && <ToastHost channel="activity-sheet" />}
    </>
  );
}
export function SavingFeedbackShell({ children }: PropsWithChildren) {
  const { repository, state } = useActivityState();
  const { activity } = useRuntime();
  const seen = useRef({ repository, sequence: state?.recoverySequence ?? 0 });
  useEffect(() => {
    if (seen.current.repository !== repository) {
      dismissActivityToasts();
      seen.current = { repository, sequence: state?.recoverySequence ?? 0 };
      return;
    }
    const sequence = state?.recoverySequence ?? 0;
    if (repository && sequence > seen.current.sequence) {
      seen.current.sequence = sequence;
      showRecoveryToast(
        activity.toastChannel,
        `${repository.accountId}:${sequence}`,
      );
    }
  }, [repository, state?.recoverySequence, activity]);
  useEffect(() => dismissActivityToasts, []);
  useSavingProblemFeedback(repository, state);
  return (
    <View style={{ flex: 1 }}>
      {children}
      <SavingNotice />
      <ToastHost channel="activity" />
    </View>
  );
}

/**
 * One error buzz when the saving card appears while the app is open. Only the
 * app shell watches, so a sheet's copy of the card cannot buzz twice. A card
 * already there when saved data loads, or for a new account, stays quiet.
 */
function useSavingProblemFeedback(
  repository: ReturnType<typeof useActivityState>['repository'],
  state: ReturnType<typeof useActivityState>['state'],
) {
  const feedback = useHapticFeedback();
  const problem = hasSavingProblem(state);
  const ready = !!state?.ready;
  const seen = useRef({ repository, problem, ready });
  useEffect(() => {
    const previous = seen.current;
    seen.current = { repository, problem, ready };
    if (
      previous.repository === repository &&
      previous.ready &&
      !previous.problem &&
      problem
    )
      feedback('error');
  }, [repository, problem, ready, feedback]);
}
