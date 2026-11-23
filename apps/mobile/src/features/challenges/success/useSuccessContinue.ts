import { useRouter } from 'expo-router';
import { useCallback } from 'react';

/** Where Success's Continue goes for a completed attempt. Today: Reflection. */
export function useSuccessContinue() {
  const router = useRouter();
  return useCallback(
    (attemptId: string) =>
      router.replace({ pathname: '/reflection', params: { attemptId } }),
    [router],
  );
}
