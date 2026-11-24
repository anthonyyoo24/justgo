import { useEffect, useState } from 'react';
import {
  useIdentity,
  useJournal,
  useRuntime,
} from '../../providers/AppProvider';

type HandoffFailure = 'journal' | 'openers';

/** Each message names what failed: this phone's saved entries or the openers download. */
const handoffErrors: Record<HandoffFailure, string> = {
  journal: 'Your saved entries on this phone couldn’t load. Try again.',
  // The saved provider journeys assert this text, so its Opener wording moves with them.
  openers:
    'Your challenges couldn’t load. Check your connection and try again.',
};

/** Keep the provider page in place until the signed-in owner’s deck is available. */
export function useSignInHandoff(focused: boolean, returnToData: boolean) {
  const identity = useIdentity();
  const repository = useJournal();
  const { challenges } = useRuntime();
  const [attempt, setAttempt] = useState(0);
  const [prepared, setPrepared] = useState<{
    key: string;
    attempt: number;
    failure: HandoffFailure | null;
  } | null>(null);
  const account = identity.account;
  const key = account ? `${account.userId}:${account.sessionId}` : null;
  const connected =
    focused && !!account && !identity.busy && !identity.deletionStatus;
  const canPrepare =
    connected && !returnToData && repository?.accountId === account?.userId;

  useEffect(() => {
    if (!canPrepare || !key || !repository) return;
    let current = true;
    const finish = (failure: HandoffFailure | null) => {
      if (current) setPrepared({ key, attempt, failure });
    };
    // refresh owns transport errors and may retain a usable cached catalog.
    // Its resolved promise alone is not evidence that an owned deck is ready.
    void challenges.refresh().then(
      () => {
        const journal = repository.store.getState();
        const deck = challenges.getSnapshot();
        finish(
          !journal.ready || journal.hydrationError
            ? 'journal'
            : deck.queues[deck.selected]?.cards.length
              ? null
              : 'openers',
        );
      },
      () => finish('openers'),
    );
    return () => {
      current = false;
    };
  }, [canPrepare, key, repository, challenges, attempt]);

  const result =
    prepared?.key === key && prepared.attempt === attempt ? prepared : null;
  const destination: '/data' | '/(tabs)' | null = !connected
    ? null
    : returnToData
      ? '/data'
      : result && !result.failure
        ? '/(tabs)'
        : null;
  const failure = canPrepare ? (result?.failure ?? null) : null;
  return {
    destination,
    error: failure ? handoffErrors[failure] : '',
    /** A saved-entries failure is on this phone, so it names no connection. */
    retryLabel: failure === 'journal' ? 'Try again' : undefined,
    retry: () => setAttempt((value) => value + 1),
  };
}
