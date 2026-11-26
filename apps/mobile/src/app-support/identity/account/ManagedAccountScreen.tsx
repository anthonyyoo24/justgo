import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import { useRuntime } from '../../providers/AppProvider';
import { DeleteAccountConfirmation } from '../deletion/DeleteAccountConfirmation';
import { useAccountDeletionDialog } from '../deletion/useAccountDeletionDialog';
import { ConfirmationModal } from '../../../components/modals/ConfirmationModal';
import { useLogoutDialog } from './useLogoutDialog';
import { SettingsPage } from '../../../components/settings/SettingsPage';
import {
  SettingsActionRow,
  SettingsGroup,
} from '../../../components/settings/SettingsRows';
import { SettingsToggleRow } from '../../../components/settings/SettingsToggleRow';
import { ScaledText as Text } from '../../../components/typography/ScaledText';
import { useReduceMotion } from '../../../platform/motion/motion';
import { spacing, typography } from '../../../theme/tokens';
import { useTheme } from '../../../platform/appearance/appearance';

export function ManagedAccountScreen() {
  const { identity } = useRuntime();
  const { state, pending, open, dialog } = useAccountDeletionDialog();
  const router = useRouter();
  const reduceMotion = useReduceMotion();
  const theme = useTheme().colors;
  const logout = useLogoutDialog();
  if (!('signIn' in identity)) return null;
  const activeProvider =
    state.account && 'provider' in state ? state.provider : null;
  const name = (provider: 'apple' | 'google') =>
    provider === 'apple' ? 'Apple' : 'Google';
  return (
    <SettingsPage title="Account" titleHidden backHref="/settings">
      <SettingsGroup
        title="Login methods"
        rowPadding={11}
        footnote={
          activeProvider
            ? `Turn off ${name(activeProvider)} to log out on this phone. Your saved data stays here.`
            : undefined
        }
      >
        {(['apple', 'google'] as const).map((provider) => (
          <SettingsToggleRow
            key={provider}
            icon={provider}
            label={provider === 'apple' ? 'Apple' : 'Google'}
            hint={
              activeProvider === provider
                ? `You’re signed in with ${provider === 'apple' ? 'Apple' : 'Google'}. Turn off to log out on this phone.`
                : `Sign in with ${provider === 'apple' ? 'Apple' : 'Google'}.`
            }
            subtitle={
              activeProvider === provider
                ? `You’re signed in with ${name(provider)}.`
                : `Sign in with ${name(provider)}.`
            }
            value={activeProvider === provider}
            busy={state.busy}
            disabled={state.busy || pending || !state.initialized}
            reduceMotion={reduceMotion}
            onValueChange={() => {
              if (activeProvider === provider) logout.open();
              else
                router.push({
                  pathname: '/account/sign-in',
                  params: {
                    provider,
                    ...(state.account ? { switchProvider: '1' } : {}),
                  },
                });
            }}
          />
        ))}
      </SettingsGroup>
      {(state.account || pending) && (
        <SettingsGroup rowPadding={10}>
          <SettingsActionRow
            icon="delete"
            label="Delete account"
            destructive
            chevron
            disabled={state.busy}
            onPress={open}
          />
        </SettingsGroup>
      )}
      {!!state.message &&
        (state.account || pending) &&
        !dialog &&
        !logout.dialog && (
          <Text
            accessibilityRole="alert"
            style={[styles.message, { color: theme.text }]}
          >
            {state.message}
          </Text>
        )}
      {dialog && <DeleteAccountConfirmation {...dialog} />}
      {logout.dialog && (
        <ConfirmationModal
          {...logout.dialog}
          title="Log out?"
          message="Your saved data will stay on this phone. Account syncing will stop until you sign in again."
          confirmLabel="Log out"
          progressLabel="Logging out"
        />
      )}
    </SettingsPage>
  );
}
const styles = StyleSheet.create({
  message: { ...typography.caption, padding: spacing.lg },
});
