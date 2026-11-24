import { useFonts } from 'expo-font';
import type { ComponentProps } from 'react';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Inter_800ExtraBold } from '@expo-google-fonts/inter/800ExtraBold';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Text, View } from 'react-native';
import { AppProvider, useIdentity } from '../app-support/providers/AppProvider';
import { SavingFeedbackShell } from '../app-support/saving/SavingFeedback';
import { colors } from '../theme/tokens';
import { AppLoadingScreen } from '../app-support/loading/AppLoadingScreen';
import { ChallengeActivityProvider } from '../features/challenges/active/ChallengeActivityProvider';
import { MotionPreferencesProvider } from '../platform/motion/MotionPreferencesProvider';
import { HapticsPreferencesProvider } from '../platform/haptics/HapticsPreferencesProvider';
import { AppearancePreferencesProvider } from '../platform/appearance/AppearancePreferencesProvider';
import { useTheme } from '../platform/appearance/appearance';
import { displayFontFamilies } from '../platform/fonts/display-font';
import { welcomeBackgroundColor } from '../app-support/identity/welcome/welcome-artwork';
import {
  WelcomeTransition,
  useWelcomeTransition,
} from '../app-support/identity/welcome/WelcomeTransition';
import { AppStartup, StartupSurface } from '../app-support/startup/AppStartup';
import { holdNativeSplash } from '../app-support/startup/native-splash';
import { RouteErrorScreen } from '../app-support/fallbacks/RouteErrorScreen';

holdNativeSplash();

export function ErrorBoundary(props: ComponentProps<typeof RouteErrorScreen>) {
  return (
    <StartupSurface ready>
      <RouteErrorScreen {...props} />
    </StartupSurface>
  );
}

// Protected cold links return through access while identity and local data hydrate.
export const unstable_settings = { anchor: 'access' };

export default function RootLayout() {
  // Embedded iOS fonts use their PostScript names. Register the established
  // theme aliases here as well, preserving native and web text styling.
  const [interLoaded, interError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });
  // Web loads Libre Baskerville for display text. Native loads nothing here.
  const [displayLoaded, displayError] = useFonts(displayFontFamilies);
  const loaded = interLoaded && displayLoaded;
  const error = interError ?? displayError;
  if (error)
    return (
      <StartupSurface ready>
        <View
          style={{
            flex: 1,
            justifyContent: 'center',
            padding: 28,
            backgroundColor: colors.cream,
          }}
        >
          <Text accessibilityRole="alert">
            The app’s fonts couldn’t load. Please reopen JustGO.
          </Text>
        </View>
      </StartupSurface>
    );
  if (!loaded) return <AppLoadingScreen />;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <MotionPreferencesProvider>
        <HapticsPreferencesProvider>
          <AppearancePreferencesProvider>
            <ThemedStatusBar />
            <AppProvider>
              <AppStartup>
                <SavingFeedbackShell>
                  <WelcomeTransition>
                    <ChallengeActivityProvider>
                      <Navigation />
                    </ChallengeActivityProvider>
                  </WelcomeTransition>
                </SavingFeedbackShell>
              </AppStartup>
            </AppProvider>
          </AppearancePreferencesProvider>
        </HapticsPreferencesProvider>
      </MotionPreferencesProvider>
    </GestureHandlerRootView>
  );
}
function ThemedStatusBar() {
  return <StatusBar style={useTheme().statusBar} />;
}
function Navigation() {
  const identity = useIdentity();
  const theme = useTheme();
  const deleted = identity.deletionStatus === 'deleted';
  const awaitingAccess = useWelcomeTransition();
  const welcome = deleted || identity.needsWelcome;
  // Resolve the saved collection before protected routes choose their initial
  // destination. Otherwise a cold local-history link is pruned as a new install.
  if (!identity.initialized)
    return <AppLoadingScreen label="Loading saved data" />;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'none',
        contentStyle: {
          backgroundColor: welcome
            ? welcomeBackgroundColor
            : theme.colors.background,
        },
      }}
    >
      <Stack.Screen name="access" />
      <Stack.Screen name="acceptance" options={{ gestureEnabled: false }} />
      <Stack.Screen name="account/sign-in" />
      <Stack.Screen name="auth/callback" />
      {/* Welcome owns its sign-in handoff until access and challenges are ready. */}
      <Stack.Protected
        guard={welcome || (!!identity.account && !identity.deletionStatus)}
      >
        <Stack.Screen name="welcome" options={{ gestureEnabled: false }} />
      </Stack.Protected>
      {/* Removing these routes also removes the deleted account's Back history. */}
      <Stack.Protected guard={!deleted && !awaitingAccess}>
        <Stack.Screen name="settings" />
        <Stack.Screen name="data" />
        <Stack.Screen name="delete-account" />
        <Stack.Screen name="recovery" />
        <Stack.Screen name="account/recover" />
        <Stack.Screen name="account/keys" />
        <Stack.Screen name="account/devices" />
        <Stack.Screen name="account/transfer" />
        <Stack.Screen name="account/troubleshooting" />
      </Stack.Protected>
      <Stack.Protected
        guard={
          !identity.deletionStatus &&
          !welcome &&
          (!!identity.account ||
            ('collectionId' in identity && !!identity.collectionId)) &&
          !awaitingAccess
        }
      >
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      <Stack.Protected
        guard={
          !identity.deletionStatus &&
          !welcome &&
          !awaitingAccess &&
          (!!identity.account ||
            ('collectionId' in identity && !!identity.collectionId))
        }
      >
        <Stack.Screen
          name="(challenge)/challenge"
          options={{ gestureEnabled: false }}
        />
        <Stack.Screen
          name="(challenge)/success"
          options={{ gestureEnabled: false }}
        />
        <Stack.Screen
          name="(challenge)/streak"
          options={{ gestureEnabled: false }}
        />
        <Stack.Screen
          name="(challenge)/reflection"
          options={{ gestureEnabled: false }}
        />
      </Stack.Protected>
      <Stack.Protected guard={!welcome && __DEV__}>
        <Stack.Screen name="preview" />
      </Stack.Protected>
    </Stack>
  );
}
