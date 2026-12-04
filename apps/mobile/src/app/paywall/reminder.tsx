import { useRouter } from 'expo-router';
import { useRuntime } from '../../app-support/providers/AppProvider';
import { ReminderAskScreen } from '../../features/paywall/ReminderAskScreen';
import { showRestoreUnavailable } from '../../features/paywall/restore';

const noReminder = () => Promise.resolve();

/**
 * PW 2. Asking through the trial reminder marks the question asked, so the
 * later reminder prompt never stacks on it. Web has no trial reminder.
 */
export default function PaywallReminderRoute() {
  const router = useRouter();
  const { trialReminder } = useRuntime();
  return (
    <ReminderAskScreen
      requestPermission={
        trialReminder ? () => trialReminder.requestPermission() : noReminder
      }
      // P16-9 opens the Superwall paywall here instead.
      onContinue={() => router.replace('/')}
      onRestore={showRestoreUnavailable}
      onBack={router.canGoBack() ? () => router.back() : undefined}
    />
  );
}
