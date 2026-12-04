import { useRouter } from 'expo-router';
import { WelcomeProScreen } from '../../features/paywall/WelcomeProScreen';

/** PW 7. P16-9 opens it once a purchase starts the free trial. */
export default function PaywallWelcomeRoute() {
  const router = useRouter();
  return <WelcomeProScreen onContinue={() => router.replace('/')} />;
}
