import { useLocalSearchParams } from 'expo-router';
import { MissingCompletion, useOwnedAttempt } from './owned-attempt';
import { SuccessView } from './SuccessView';
import { useSuccessContinue } from './useSuccessContinue';

export function SuccessScreen() {
  const { attemptId } = useLocalSearchParams<{ attemptId?: string }>();
  const attempt = useOwnedAttempt(attemptId);
  const continueFromSuccess = useSuccessContinue();
  if (attempt)
    return <SuccessView onContinue={() => continueFromSuccess(attempt.id)} />;
  return <MissingCompletion />;
}
