import {
  AppState,
  Platform,
  TurboModuleRegistry,
  type TurboModule,
} from 'react-native';
import type { HapticAdapter, HapticFeedback } from './haptics';

type Pulsar = typeof import('react-native-pulsar');
type Pattern = import('react-native-pulsar').Pattern;
type PatternModule = {
  PatternComposer_parsePattern(pattern: Pattern): number;
  PatternComposer_play(id: number): void;
};
type PatternFeedback = Exclude<HapticFeedback, 'completed' | 'milestone'>;

// Times are milliseconds. Amplitude and frequency run from 0 to 1, and a low
// frequency feels duller. iOS's system taps felt too faint on a real phone, so
// every action plays a full-strength Core Haptics hit with a short buzz behind
// it. The weight still follows the action: paging a month is a half-strength
// tick, since people page several in a row, a changed choice is one short hit,
// committing is a long one, and a problem repeats.
const hit = (time: number, amplitude = 1, frequency = 0.5) => ({
  time,
  amplitude,
  frequency,
});
const buzz = (
  amplitude: number,
  ms: number,
  frequency: number,
): Pattern['continuousPattern'] => ({
  amplitude: [
    { time: 0, value: amplitude },
    { time: ms, value: 0 },
  ],
  frequency: [
    { time: 0, value: frequency },
    { time: ms, value: frequency },
  ],
});
export const hapticPatterns = {
  tick: {
    discretePattern: [hit(0, 0.5, 0.8)],
    continuousPattern: buzz(0.25, 20, 0.6),
  },
  selection: {
    discretePattern: [hit(0, 1, 0.7)],
    continuousPattern: buzz(0.6, 40, 0.5),
  },
  accept: {
    discretePattern: [hit(0, 1, 0.5)],
    continuousPattern: buzz(1, 110, 0.3),
  },
  decline: {
    discretePattern: [hit(0, 1, 0.15)],
    continuousPattern: buzz(0.9, 110, 0.1),
  },
  success: {
    discretePattern: [hit(0, 0.85, 0.5), hit(120, 1, 0.6)],
    continuousPattern: buzz(0.8, 200, 0.4),
  },
  warning: {
    discretePattern: [hit(0, 1, 0.6), hit(150, 1, 0.6)],
    continuousPattern: buzz(0.9, 250, 0.5),
  },
  error: {
    discretePattern: [hit(0, 1, 0.3), hit(90, 1, 0.3), hit(180, 1, 0.3)],
    continuousPattern: buzz(1, 280, 0.2),
  },
} satisfies Record<PatternFeedback, Pattern>;
const parsed = new Map<PatternFeedback, number>();

function loadPulsar() {
  if (Platform.OS !== 'ios' || !TurboModuleRegistry.get('RNPulsar'))
    return null;
  // Pulsar enforces its native module at import time. Older binaries must
  // remain usable without loading that SDK or producing tactile feedback.
  return require('react-native-pulsar') as Pulsar;
}

function playPattern(feedback: PatternFeedback) {
  const native = TurboModuleRegistry.get<PatternModule & TurboModule>(
    'RNPulsar',
  );
  if (!native) return;
  let id = parsed.get(feedback);
  if (id === undefined) {
    // Patterns never change, so each is parsed once and replayed by id.
    id = native.PatternComposer_parsePattern(hapticPatterns[feedback]);
    parsed.set(feedback, id);
  }
  native.PatternComposer_play(id);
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
      // The four-tap `completed` comparison keeps the system heavy tap.
      if (feedback === 'milestone') sdk.Presets.fanfare();
      else if (feedback === 'completed') sdk.Presets.System.impactHeavy();
      else playPattern(feedback);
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
