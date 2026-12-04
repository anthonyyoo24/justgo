import { useRouter } from 'expo-router';
import { TrialExplainerScreen } from '../../features/paywall/TrialExplainerScreen';
import { showRestoreUnavailable } from '../../features/paywall/restore';

/** PW 1. P16-9 places it before the Superwall paywall; it leads to PW 2. */
export default function PaywallTrialRoute() {
  const router = useRouter();
  return (
    <TrialExplainerScreen
      onStart={() => router.push('/paywall/reminder')}
      onRestore={showRestoreUnavailable}
    />
  );
}
