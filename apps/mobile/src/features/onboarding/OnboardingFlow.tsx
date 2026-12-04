import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  AppearanceContext,
  useAppearancePreferences,
} from '../../platform/appearance/appearance';
import { themes } from '../../theme/palettes';
import { onboardingColors } from './components/onboarding-style';
import {
  OnboardingProvider,
  useOnboarding,
  type OnboardingStorage,
} from './OnboardingProvider';
import { onboardingScreens } from './screens';
import type { StepId } from './flow';

/**
 * A finished flow enters the app as the old Welcome's Continue did: `onEnter`
 * starts the entry cover, and the Terms' Continue creates the guest
 * collection. JG 4 is the only Welcome, so nothing returns to `/welcome`.
 */
function EnterApp({ onEnter }: { onEnter: (() => void) | undefined }) {
  useEffect(() => {
    onEnter?.();
  }, [onEnter]);
  return <Redirect href="/acceptance" />;
}

function CurrentStep({ onEnter }: { onEnter: (() => void) | undefined }) {
  const { step, completed } = useOnboarding();
  if (completed) return <EnterApp onEnter={onEnter} />;
  const Screen = onboardingScreens[step];
  return <Screen key={step} />;
}

/**
 * The navy onboarding flow. It draws navy whatever theme the phone saved,
 * with a light status bar, shows the screen for the saved step, and enters
 * the app once the last step is done. `openAt` reopens the flow on a step,
 * such as JG 4 for an account that was just deleted.
 */
export function OnboardingFlow({
  storage,
  openAt,
  onEnter,
}: {
  storage?: OnboardingStorage;
  openAt?: StepId | undefined;
  /** Runs once the finished flow hands over to the Terms. */
  onEnter?: (() => void) | undefined;
}) {
  const saved = useAppearancePreferences();
  const navy = useMemo(() => ({ ...saved, ...themes.dark }), [saved]);
  return (
    <AppearanceContext.Provider value={navy}>
      <View style={styles.screen}>
        <StatusBar style="light" />
        <OnboardingProvider storage={storage} openAt={openAt}>
          <CurrentStep onEnter={onEnter} />
        </OnboardingProvider>
      </View>
    </AppearanceContext.Provider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: onboardingColors.background },
});
