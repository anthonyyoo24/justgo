import { AppState, Platform, TurboModuleRegistry } from 'react-native';
import type { HapticAdapter, HapticFeedback } from './haptics';

type Pulsar = typeof import('react-native-pulsar');

// The weight of each tap follows the weight of the action, so a changed choice
// never feels like committing to a challenge. Real completion plays Batter;
// `completed` here is only the four-tap development comparison.
const systemTap = {
  accept: 'impactHeavy',
  completed: 'impactHeavy',
  decline: 'impactSoft',
  error: 'notificationError',
  selection: 'selection',
  success: 'notificationSuccess',
  warning: 'notificationWarning',
} as const satisfies Record<
  Exclude<HapticFeedback, 'milestone'>,
  keyof Pulsar['Presets']['System']
>;

function loadPulsar() {
  if (Platform.OS !== 'ios' || !TurboModuleRegistry.get('RNPulsar'))
    return null;
  // Pulsar enforces its native module at import time. Older binaries must
  // remain usable without loading that SDK or producing tactile feedback.
  return require('react-native-pulsar') as Pulsar;
}

export const hapticAdapter: HapticAdapter = {
  isAvailable: () => {
    try {
      return (loadPulsar()?.Settings.getHapticsSupportLevel() ?? 0) > 0;
    } catch {
      return false;
    }
  },
  async play(feedback, stillAllowed) {
    const pulses = feedback === 'completed' ? 4 : 1;
    for (let pulse = 0; pulse < pulses; pulse++) {
      if (
        !hapticAdapter.isAvailable() ||
        !stillAllowed() ||
        AppState.currentState !== 'active'
      )
        return;
      const sdk = loadPulsar();
      if (!sdk) return;
      sdk.Settings.enableSound(false);
      // A streak milestone plays Pulsar's Fanfare, a fuller pattern than a tap.
      if (feedback === 'milestone') sdk.Presets.fanfare();
      else sdk.Presets.System[systemTap[feedback]]();
      if (pulse < pulses - 1)
        await new Promise<void>((resolve) => setTimeout(resolve, 70));
    }
  },
  playPreset: (preset) => {
    if (AppState.currentState !== 'active') return;
    const sdk = loadPulsar();
    if (!sdk || !hapticAdapter.isAvailable())
      throw new Error('Pulsar module unavailable');
    sdk.Settings.enableSound(false);
    sdk.Presets[preset]();
  },
  stop: () => {
    loadPulsar()?.Settings.stopHaptics();
  },
};
