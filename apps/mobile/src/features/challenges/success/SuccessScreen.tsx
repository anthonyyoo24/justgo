import { useLocalSearchParams } from 'expo-router';
import { useDeckProgress } from '../deck/useDeckProgress';
import { MissingCompletion, useOwnedAttempt } from './owned-attempt';
import { SuccessView } from './SuccessView';
import { useSuccessContinue } from './useSuccessContinue';

export function SuccessScreen() {
  const { attemptId } = useLocalSearchParams<{ attemptId?: string }>();
  const attempt = useOwnedAttempt(attemptId);
  const continueFromSuccess = useSuccessContinue();
  const progress = useDeckProgress();
  if (attempt)
    return (
      <SuccessView
        progress={progress}
        onContinue={() => continueFromSuccess(attempt.id)}
      />
    );
  return <MissingCompletion />;
}
