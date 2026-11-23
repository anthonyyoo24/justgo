import { useRouter } from 'expo-router';
import { Text } from 'react-native';
import { Screen } from '../../../components/Screen';
import { PrimaryButton } from '../../../components/PrimaryButton';
import {
  useIdentity,
  useJournal,
  useRuntime,
} from '../../../app-support/providers/AppProvider';

/**
 * The local completion a Success or streak route names, only when it belongs
 * to the signed-in account or the guest collection on this phone.
 */
export function useOwnedAttempt(attemptId: string | undefined) {
  const identity = useIdentity();
  const owner =
    identity.account?.userId ??
    ('collectionId' in identity && typeof identity.collectionId === 'string'
      ? identity.collectionId
      : null);
  const repository = useJournal();
  return owner && attemptId && repository?.accountId === owner
    ? repository.getAttempt(attemptId)
    : undefined;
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
