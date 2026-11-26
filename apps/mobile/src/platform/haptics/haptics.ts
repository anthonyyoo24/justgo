import { createContext, useContext } from 'react';
import type { PulsarPreset } from './completion/completion-haptics';
export const hapticsPreferenceKey = 'justgo:haptics:v1';

/**
 * The app's touch vocabulary. `accept` commits to a challenge, `decline`
 * acknowledges a skip or a give-up, `selection` ticks a changed choice or a
 * crossed threshold, `tick` is the lightest touch for paging through months,
 * and `completed` celebrates a finished challenge.
 * `success` and `error` report how a save, import, export or sign-in
 * ended, `warning` marks the final button of a destructive step, and
 * `milestone` celebrates a streak of 7, 30 or 100 days.
 */
export type HapticFeedback =
  | 'accept'
  | 'completed'
  | 'decline'
  | 'error'
  | 'milestone'
  | 'selection'
  | 'success'
  | 'tick'
  | 'warning';
export type HapticAdapter = {
  isAvailable: () => boolean;
  play: (
    feedback: HapticFeedback,
    stillAllowed: () => boolean,
  ) => Promise<void>;
  playPreset: (preset: PulsarPreset) => void;
  stop: () => void;
};
export type HapticPreferences = {
  enabled: boolean;
  available: boolean;
  loading: boolean;
  saving: boolean;
  error: string | null;
  setEnabled: (enabled: boolean) => Promise<void>;
  feedback: (feedback: HapticFeedback) => void;
};

// Guarded presentation fixtures can render outside the real root provider.
// They never produce device feedback or persist a preference.
const silent: HapticPreferences = {
  enabled: false,
  available: false,
  loading: false,
  saving: false,
  error: null,
  setEnabled: async () => {},
  feedback: () => {},
};
export const HapticsContext = createContext<HapticPreferences>(silent);
export const useHapticPreferences = () => useContext(HapticsContext);
export const useHapticFeedback = () => useHapticPreferences().feedback;
