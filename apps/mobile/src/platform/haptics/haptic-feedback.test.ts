import { AppState, Platform, TurboModuleRegistry } from 'react-native';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { createElement, type PropsWithChildren } from 'react';
import { HapticsPreferencesProvider } from './HapticsPreferencesProvider';
import { useHapticPreferences } from './haptics';
import { completionHaptics } from './completion/completion-haptics';
import { hapticAdapter, hapticPatterns } from './haptic-feedback';
import type { Pattern } from 'react-native-pulsar';

const mockLoaded = jest.fn();
const mockImpact = jest.fn();
const mockPreset = jest.fn();
const mockSupport = jest.fn(() => 3);
const mockSound = jest.fn();
const mockStop = jest.fn();
// The adapter parses each pattern once, so ids map back to the parsed pattern
// for the whole file.
const mockParsed = new Map<number, Pattern>();
const mockParse = jest.fn((pattern: Pattern) => {
  mockParsed.set(mockParsed.size + 1, pattern);
  return mockParsed.size;
});
const mockPlay = jest.fn<void, [number]>();
const patternModule = {
  getConstants: () => ({}),
  PatternComposer_parsePattern: (pattern: Pattern) => mockParse(pattern),
  PatternComposer_play: (id: number) => mockPlay(id),
};
function played() {
  return mockPlay.mock.calls.map(([id]) => {
    const pattern = mockParsed.get(id);
    return Object.entries(hapticPatterns).find(
      ([, value]) => value === pattern,
    )?.[0];
  });
}
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
}));
jest.mock('react-native-pulsar', () => {
  mockLoaded();
  return {
    Presets: {
      System: Object.fromEntries(
        [
          'impactHeavy',
          'impactSoft',
          'selection',
          'notificationSuccess',
          'notificationWarning',
          'notificationError',
        ].map((name) => [name, () => mockImpact(name)]),
      ),
      ...Object.fromEntries(
        [
          'bloom',
          'fanfare',
          'fizz',
          'flourish',
          'trumpet',
          'triumph',
          'barrage',
          'batter',
          'afterglow',
        ].map((name) => [name, () => mockPreset(name)]),
      ),
    },
    Settings: {
      enableSound: (value: boolean) => mockSound(value),
      getHapticsSupportLevel: () => mockSupport(),
      stopHaptics: () => mockStop(),
    },
  };
});
const originalState = AppState.currentState;
beforeEach(() => {
  jest.clearAllMocks();
  jest.replaceProperty(Platform, 'OS', 'ios');
  AppState.currentState = 'active';
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(patternModule);
  mockSupport.mockReturnValue(3);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  AppState.currentState = originalState;
});

it.each([
  ['accept', 1],
  ['decline', 1],
  ['selection', 1],
  ['success', 2],
  ['warning', 2],
  ['error', 3],
] as const)(
  'gives %s a full-strength pattern of %i hits without audio',
  async (feedback, hits) => {
    await hapticAdapter.play(feedback, () => true);
    expect(played()).toEqual([feedback]);
    const { discretePattern } = hapticPatterns[feedback];
    expect(discretePattern).toHaveLength(hits);
    expect(Math.max(...discretePattern.map((hit) => hit.amplitude))).toBe(1);
    expect(mockSound).toHaveBeenCalledWith(false);
    expect(mockImpact).not.toHaveBeenCalled();
    expect(mockPreset).not.toHaveBeenCalled();
  },
);
it('pages months with one half-strength tick, lighter than a selection', async () => {
  await hapticAdapter.play('tick', () => true);
  expect(played()).toEqual(['tick']);
  const amplitude = (pattern: Pattern) =>
    Math.max(...pattern.discretePattern.map((hit) => hit.amplitude));
  expect(hapticPatterns.tick.discretePattern).toHaveLength(1);
  expect(amplitude(hapticPatterns.tick)).toBe(0.5);
  expect(amplitude(hapticPatterns.tick)).toBeLessThan(
    amplitude(hapticPatterns.selection),
  );
  expect(mockSound).toHaveBeenCalledWith(false);
  expect(mockImpact).not.toHaveBeenCalled();
});
it('parses a pattern once and replays it by id', async () => {
  await hapticAdapter.play('warning', () => true);
  await hapticAdapter.play('warning', () => true);
  expect(mockPlay).toHaveBeenCalledTimes(2);
  expect(mockPlay.mock.calls[0]).toEqual(mockPlay.mock.calls[1]);
  expect(
    [...mockParsed.values()].filter(
      (pattern) => pattern === hapticPatterns.warning,
    ),
  ).toHaveLength(1);
});
it('celebrates a streak milestone with Fanfare, not a system tap', async () => {
  await hapticAdapter.play('milestone', () => true);
  expect(mockPreset.mock.calls).toEqual([['fanfare']]);
  expect(mockImpact).not.toHaveBeenCalled();
  expect(mockPlay).not.toHaveBeenCalled();
  expect(mockSound).toHaveBeenCalledWith(false);
});
it('recreates the four-heavy-tap comparison entirely through Pulsar', async () => {
  jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
  const pending = hapticAdapter.play('completed', () => true);
  expect(mockImpact).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(69);
  expect(mockImpact).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(1);
  expect(mockImpact).toHaveBeenCalledTimes(2);
  await jest.advanceTimersByTimeAsync(70);
  expect(mockImpact).toHaveBeenCalledTimes(3);
  await jest.advanceTimersByTimeAsync(70);
  await pending;
  expect(mockImpact).toHaveBeenCalledTimes(4);
  expect(mockPreset).not.toHaveBeenCalled();
  expect(jest.getTimerCount()).toBe(0);
});
it('stops remaining comparison taps when disabled or fenced', async () => {
  jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
  let allowed = true;
  const pending = hapticAdapter.play('completed', () => allowed);
  await jest.advanceTimersByTimeAsync(70);
  expect(mockImpact).toHaveBeenCalledTimes(2);
  allowed = false;
  await jest.advanceTimersByTimeAsync(70);
  await pending;
  expect(mockImpact).toHaveBeenCalledTimes(2);
  expect(jest.getTimerCount()).toBe(0);
});
it('stops a comparison burst when the app leaves the foreground', async () => {
  jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
  const pending = hapticAdapter.play('completed', () => true);
  AppState.currentState = 'background';
  await jest.advanceTimersByTimeAsync(70);
  await pending;
  expect(mockImpact).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
});
it('stops a comparison burst after a native tap fails', async () => {
  jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
  mockImpact
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(() => {
      throw new Error('unavailable');
    });
  const result = expect(
    hapticAdapter.play('completed', () => true),
  ).rejects.toThrow('unavailable');
  await jest.advanceTimersByTimeAsync(70);
  await result;
  expect(mockImpact).toHaveBeenCalledTimes(2);
  expect(jest.getTimerCount()).toBe(0);
});
it('never loads the enforcing SDK on an older binary', async () => {
  jest.mocked(TurboModuleRegistry.get).mockReturnValue(null);
  expect(hapticAdapter.isAvailable()).toBe(false);
  await hapticAdapter.play('accept', () => true);
  expect(() => hapticAdapter.playPreset('batter')).toThrow('unavailable');
  hapticAdapter.stop();
  expect(mockLoaded).not.toHaveBeenCalled();
  expect(mockImpact).not.toHaveBeenCalled();
  expect(mockPlay).not.toHaveBeenCalled();
  expect(mockStop).not.toHaveBeenCalled();
});
it('stays unavailable on unsupported hardware or a failed engine', async () => {
  mockSupport.mockReturnValue(0);
  expect(hapticAdapter.isAvailable()).toBe(false);
  await hapticAdapter.play('selection', () => true);
  expect(() => hapticAdapter.playPreset('batter')).toThrow('unavailable');
  expect(mockImpact).not.toHaveBeenCalled();
  expect(mockPlay).not.toHaveBeenCalled();
  expect(mockPreset).not.toHaveBeenCalled();
  mockSupport.mockImplementationOnce(() => {
    throw new Error('engine');
  });
  expect(hapticAdapter.isAvailable()).toBe(false);
});
it('does not produce iPhone feedback on other platforms', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  expect(hapticAdapter.isAvailable()).toBe(false);
  await hapticAdapter.play('completed', () => true);
  expect(() => hapticAdapter.playPreset('bloom')).toThrow('unavailable');
  expect(mockImpact).not.toHaveBeenCalled();
  expect(mockPlay).not.toHaveBeenCalled();
  expect(mockPreset).not.toHaveBeenCalled();
});
it('rechecks permission before producing a tap', async () => {
  await hapticAdapter.play('selection', () => false);
  expect(mockImpact).not.toHaveBeenCalled();
  expect(mockPlay).not.toHaveBeenCalled();
});
it.each(['background', 'inactive'] as const)(
  'stays quiet in %s',
  async (state) => {
    AppState.currentState = state;
    await hapticAdapter.play('selection', () => true);
    hapticAdapter.playPreset('batter');
    expect(mockImpact).not.toHaveBeenCalled();
    expect(mockPlay).not.toHaveBeenCalled();
    expect(mockPreset).not.toHaveBeenCalled();
  },
);
it('lets the provider contain native tap failures', async () => {
  mockPlay.mockImplementationOnce(() => {
    throw new Error('unavailable');
  });
  await expect(hapticAdapter.play('selection', () => true)).rejects.toThrow(
    'unavailable',
  );
});
it.each(completionHaptics.filter(({ id }) => id !== 'current'))(
  'plays $label through Pulsar with audio disabled',
  ({ id }) => {
    if (id === 'current') throw new Error('Expected a Pulsar preset');
    hapticAdapter.playPreset(id);
    expect(mockSound).toHaveBeenCalledWith(false);
    expect(mockPreset).toHaveBeenCalledWith(id);
    hapticAdapter.stop();
    expect(mockStop).toHaveBeenCalledTimes(1);
  },
);
it('supports taps, Batter and stop in production', async () => {
  const development = globalThis as typeof globalThis & { __DEV__: boolean };
  const original = development.__DEV__;
  try {
    development.__DEV__ = false;
    await hapticAdapter.play('accept', () => true);
    hapticAdapter.playPreset('batter');
    hapticAdapter.stop();
    expect(played()).toEqual(['accept']);
    expect(mockPreset).toHaveBeenCalledWith('batter');
    expect(mockStop).toHaveBeenCalledTimes(1);
  } finally {
    development.__DEV__ = original;
  }
});

it('wires the real provider to Pulsar for every product action and respects saved off', async () => {
  const storage = {
    getItem: async () => 'false',
    setItem: jest
      .fn<Promise<void>, [string, string]>()
      .mockResolvedValue(undefined),
  };
  const wrapper = ({ children }: PropsWithChildren) =>
    createElement(HapticsPreferencesProvider, { storage }, children);
  const hook = await renderHook(useHapticPreferences, { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  for (const kind of ['accept', 'decline', 'selection', 'completed'] as const)
    await act(async () => hook.result.current.feedback(kind));
  expect(mockImpact).not.toHaveBeenCalled();
  expect(mockPlay).not.toHaveBeenCalled();
  expect(mockPreset).not.toHaveBeenCalled();
  await act(async () => hook.result.current.setEnabled(true));
  expect(mockPlay).toHaveBeenCalledTimes(1);
  await act(async () => hook.result.current.feedback('accept'));
  await act(async () => hook.result.current.feedback('decline'));
  await act(async () => hook.result.current.feedback('selection'));
  await act(async () => hook.result.current.feedback('completed'));
  // Turning feedback on confirms with a selection tick.
  expect(played()).toEqual(['selection', 'accept', 'decline', 'selection']);
  expect(mockImpact).not.toHaveBeenCalled();
  expect(mockPreset.mock.calls).toEqual([['batter']]);
  await act(async () => hook.result.current.setEnabled(false));
  for (const kind of ['accept', 'decline', 'selection', 'completed'] as const)
    await act(async () => hook.result.current.feedback(kind));
  expect(mockPlay).toHaveBeenCalledTimes(4);
  expect(mockPreset).toHaveBeenCalledTimes(1);
  expect(storage.setItem.mock.calls.map((args) => args[1])).toEqual([
    'true',
    'false',
  ]);
  await hook.unmount();
  expect(mockStop).toHaveBeenCalled();
});
