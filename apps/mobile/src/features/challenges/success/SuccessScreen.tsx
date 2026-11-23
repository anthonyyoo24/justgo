import { useLocalSearchParams } from 'expo-router';
import {
  CompletionLoading,
  MissingCompletion,
  useOwnedAttempt,
} from './owned-attempt';
import { SuccessView } from './SuccessView';
import { useSuccessContinue } from './useSuccessContinue';

export function SuccessScreen() {
  const { attemptId } = useLocalSearchParams<{ attemptId?: string }>();
  const owned = useOwnedAttempt(attemptId);
  const continueFromSuccess = useSuccessContinue();
  switch (owned.status) {
    case 'loading':
      return <CompletionLoading testID="success-loading" />;
    case 'missing':
      return <MissingCompletion />;
    case 'found':
      return (
        <SuccessView onContinue={() => continueFromSuccess(owned.attempt.id)} />
      );
  }
}
