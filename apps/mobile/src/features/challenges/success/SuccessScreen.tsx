import { useLocalSearchParams } from 'expo-router';
import {
  CompletionLoading,
  MissingCompletion,
  useOwnedAttempt,
} from './owned-attempt';
import { successMessage } from './copy';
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
        <SuccessView
          message={successMessage(owned.attempt)}
          onContinue={() => continueFromSuccess(owned.attempt.id)}
        />
      );
  }
}
