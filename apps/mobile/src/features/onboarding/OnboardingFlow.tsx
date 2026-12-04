import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo } from 'react';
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

function CurrentStep() {
  const { step, completed } = useOnboarding();
  if (completed) return <Redirect href="/welcome" />;
  const Screen = onboardingScreens[step];
  return <Screen key={step} />;
}

/**
 * The navy onboarding flow. It draws navy whatever theme the phone saved,
 * with a light status bar, shows the screen for the saved step, and hands
 * over to Welcome once the last step is done.
 */
export function OnboardingFlow({
  storage,
  now,
}: {
  storage?: OnboardingStorage;
  /** The clock the plan's dates read. Tests pass a fixed one. */
  now?: () => number;
}) {
  const saved = useAppearancePreferences();
  const navy = useMemo(() => ({ ...saved, ...themes.dark }), [saved]);
  return (
    <AppearanceContext.Provider value={navy}>
      <View style={styles.screen}>
        <StatusBar style="light" />
        <OnboardingProvider storage={storage} now={now}>
          <CurrentStep />
        </OnboardingProvider>
      </View>
    </AppearanceContext.Provider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: onboardingColors.background },
});
