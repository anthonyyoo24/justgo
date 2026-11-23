import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Modal, StyleSheet, View, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRuntime } from '../providers/AppProvider';
import { useTheme } from '../../platform/appearance/appearance';
import { useModalIsolation } from '../../platform/modals/useModalIsolation';
import { AcceptanceView } from './AcceptanceView';
import { useAcceptanceLinks } from './useAcceptanceLinks';

export function AcceptancePreparationCover({
  preparing,
  attempt,
  onShow,
  onRetry,
}: {
  preparing: boolean;
  attempt: number;
  onShow: () => void;
  onRetry: () => void;
}) {
  // Read the root's measured insets before presenting the native modal.
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { linkError, clearLinkError, ...links } = useAcceptanceLinks();
  const { challenges } = useRuntime();
  const state = useSyncExternalStore(
    challenges.subscribe,
    challenges.getSnapshot,
    challenges.getSnapshot,
  );
  const [timedOutAttempt, setTimedOutAttempt] = useState<number | null>(null);
  const surface = useRef<ViewInstance>(null);
  useModalIsolation(surface);
  useEffect(() => {
    if (!preparing) return;
    const timer = setTimeout(() => setTimedOutAttempt(attempt), 15_000);
    return () => clearTimeout(timer);
  }, [preparing, attempt]);
  const error =
    preparing && !state.loading
      ? (!state.queues[state.selected] && state.error) ||
        (timedOutAttempt === attempt
          ? 'Your challenges are taking longer to prepare. Please try again.'
          : '')
      : '';

  return (
    <Modal
      visible
      animationType="none"
      presentationStyle="fullScreen"
      onShow={onShow}
      onRequestClose={() => undefined}
    >
      <View
        ref={surface}
        style={[styles.surface, { backgroundColor: colors.background }]}
        accessibilityViewIsModal
        testID="acceptance-preparation-cover"
      >
        <AcceptanceView
          insets={insets}
          busy={!error}
          error={linkError || error}
          busyLabel="Preparing your challenges"
          actionLabel={error ? 'Try again' : 'Continue'}
          onContinue={() => {
            clearLinkError();
            onRetry();
          }}
          {...links}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  surface: { flex: 1 },
});
