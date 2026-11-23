import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import {
  defaultAppearance,
  themes,
  type Appearance,
} from '../../theme/palettes';
import { AppearanceContext, appearancePreferenceKey } from './appearance';

export { appearancePreferenceKey } from './appearance';
export type AppearanceStorage = Pick<
  typeof AsyncStorage,
  'getItem' | 'setItem'
>;

// The theme belongs to the installation, like Motion and Haptics, not to an
// account. Only `light` or `dark` is persisted.
export function AppearancePreferencesProvider({
  children,
  storage = AsyncStorage,
}: PropsWithChildren<{ storage?: AppearanceStorage }>) {
  // The adapter is fixed for this provider's lifetime, like its installation.
  const [adapter] = useState(() => storage);
  const [appearance, setChoice] = useState<Appearance>(defaultAppearance);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const runtime = useRef({ alive: false, busy: false, generation: 0 });

  useEffect(() => {
    const state = runtime.current;
    state.alive = true;
    state.busy = false;
    const generation = ++state.generation;
    const current = () => state.alive && generation === state.generation;
    // Input waits for hydration, so a late read cannot replace a newer choice.
    void adapter
      .getItem(appearancePreferenceKey)
      .then((value) => {
        if (current())
          setChoice(
            value === 'light' || value === 'dark' ? value : defaultAppearance,
          );
      })
      .catch(() => {
        if (current())
          setError('Your theme couldn’t load. Try saving it again.');
      })
      .finally(() => {
        if (current()) setLoading(false);
      });
    return () => {
      state.alive = false;
      state.generation++;
    };
  }, [adapter]);

  const setAppearance = useCallback(
    async (next: Appearance) => {
      const state = runtime.current;
      if (!state.alive || loading || state.busy) return;
      state.busy = true;
      const generation = state.generation;
      const current = () => state.alive && generation === state.generation;
      setSaving(true);
      setError(null);
      try {
        await adapter.setItem(appearancePreferenceKey, next);
        if (current()) setChoice(next);
      } catch {
        if (current()) setError('Your theme couldn’t save. Please try again.');
      } finally {
        if (generation === state.generation) {
          state.busy = false;
          if (state.alive) setSaving(false);
        }
      }
    },
    [loading, adapter],
  );

  const value = useMemo(
    () => ({
      ...themes[appearance],
      loading,
      saving,
      error,
      setAppearance,
    }),
    [appearance, loading, saving, error, setAppearance],
  );
  return (
    <AppearanceContext.Provider value={value}>
      {children}
    </AppearanceContext.Provider>
  );
}
