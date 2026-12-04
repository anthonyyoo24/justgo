import { Redirect, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useIdentity, useRuntime } from '../../providers/AppProvider';
import { ScaledText as Text } from '../../../components/typography/ScaledText';
import { SettingsPage } from '../../../components/settings/SettingsPage';
import { useTheme } from '../../../platform/appearance/appearance';
import { spacing, typography } from '../../../theme/tokens';
import { useAcceptanceLinks } from '../../acceptance/useAcceptanceLinks';
import { ProviderButtons } from '../auth/ProviderButtons';
import { useProviderSignIn } from './useProviderSignIn';
import { welcomeHref } from '../../../features/onboarding/flag';

export function ProviderSignInScreen() {
  const { identity } = useRuntime();
  const state = useIdentity();
  const params = useLocalSearchParams<{
    provider?: string;
    returnTo?: string;
    switchProvider?: string;
  }>();
  const returnToData = params.returnTo === 'data';
  const switchProvider = params.switchProvider === '1';
  const links = useAcceptanceLinks();
  const { colors } = useTheme();
  const ground = { color: colors.text };
  const errorColor = { color: colors.errorText };
  const provider =
    params.provider === 'apple' || params.provider === 'google'
      ? params.provider
      : undefined;
  const signIn = useProviderSignIn(
    'signIn' in identity ? identity : null,
    'directSignInFailure' in state ? state : null,
    {
      provider,
      returnToData,
      switchProvider,
      clearLinkError: links.clearLinkError,
    },
  );
  if (!('signIn' in identity)) return <Redirect href="/recovery" />;
  if (signIn.destination) return <Redirect href={signIn.destination} />;
  return (
    <SettingsPage
      title="Sign in"
      backHref={state.needsWelcome ? welcomeHref() : '/recovery'}
    >
      <View style={styles.content}>
        <Text accessibilityRole="header" style={[styles.title, ground]}>
          Keep your data with your account
        </Text>
        <Text style={[styles.body, ground]}>
          Signing in saves your challenge history, feelings and reflections to
          JustGO’s cloud service so they can sync across your signed-in devices.
        </Text>
        <Text style={[styles.body, ground]}>
          Your saved entries on this phone will be included. You’ll keep the
          same journal when you sign in or log out.
        </Text>
        <ProviderButtons
          provider={provider}
          disabled={state.busy || !state.initialized}
          busyProvider={signIn.busyProvider}
          retry={signIn.retryHandoff}
          onSignIn={(selected) => {
            void signIn.signIn(selected);
          }}
        />
        {!!(signIn.error || links.linkError) && (
          <Text accessibilityRole="alert" style={[styles.error, errorColor]}>
            {links.linkError || signIn.error}
          </Text>
        )}
        {__DEV__ && !!signIn.error && !!signIn.reference && (
          <Text selectable style={[styles.error, errorColor]}>
            {signIn.reference}
          </Text>
        )}
        <View style={styles.links}>
          <Text
            accessibilityRole="link"
            onPress={links.onOpenTerms}
            style={[styles.link, ground]}
          >
            Terms of Service
          </Text>
          <Text
            accessibilityRole="link"
            onPress={links.onOpenPrivacy}
            style={[styles.link, ground]}
          >
            Privacy Policy
          </Text>
        </View>
      </View>
    </SettingsPage>
  );
}
const styles = StyleSheet.create({
  content: { padding: spacing.xl, gap: spacing.xl },
  title: typography.heading,
  body: typography.body,
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
  link: {
    ...typography.caption,
    textDecorationLine: 'underline',
  },
  error: typography.caption,
});
