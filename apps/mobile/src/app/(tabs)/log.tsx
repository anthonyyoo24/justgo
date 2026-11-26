import { useCallback } from 'react';
import { router, useFocusEffect } from 'expo-router';

/**
 * The native tab bar needs a route behind its "+" tab. The tab never opens
 * it, so a deep link here goes back to Openers.
 */
export default function LogRoute() {
  useFocusEffect(
    useCallback(() => {
      router.replace('/');
    }, []),
  );
  return null;
}
