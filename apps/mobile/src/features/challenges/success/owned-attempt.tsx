import type { Attempt } from '@justgo/contracts';
import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { Screen } from '../../../components/Screen';
import { PrimaryButton } from '../../../components/PrimaryButton';
import {
  useActivityState,
  useIdentity,
  useRuntime,
} from '../../../app-support/providers/AppProvider';
import { useTheme } from '../../../platform/appearance/appearance';

/**
 * The local completion a Success or streak route names. It is `loading`
 * while the owner's saved activity is still being read, and `missing` when the
 * attempt is not on this phone or belongs to another account or collection.
 */
export type OwnedAttempt =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'found'; attempt: Attempt };

export function useOwnedAttempt(attemptId: string | undefined): OwnedAttempt {
  const identity = useIdentity();
  const { repository, state } = useActivityState();
  const owner =
    identity.account?.userId ??
    ('collectionId' in identity && typeof identity.collectionId === 'string'
      ? identity.collectionId
      : null);
  if (!owner || !attemptId || repository?.accountId !== owner)
    return { status: 'missing' };
  if (!state?.ready) return { status: 'loading' };
  const attempt = repository.getAttempt(attemptId);
  return attempt ? { status: 'found', attempt } : { status: 'missing' };
}

/** The empty ground a completion route shows while its saved activity loads. */
export function CompletionLoading({ testID }: { testID: string }) {
  const { colors } = useTheme();
  return (
    <View
      testID={testID}
      style={{ flex: 1, backgroundColor: colors.background }}
    />
  );
}

/** What a completion route shows when its attempt is missing or not this owner's. */
export function MissingCompletion() {
  const { challenges } = useRuntime();
  const router = useRouter();
  return (
    <Screen title="Your completed challenge">
      <Text>Complete a challenge to see its result here.</Text>
      <PrimaryButton
        label="Back to Home"
        onPress={() => {
          void challenges.dismissSuccess();
          router.replace('/(tabs)');
        }}
      />
    </Screen>
  );
}
