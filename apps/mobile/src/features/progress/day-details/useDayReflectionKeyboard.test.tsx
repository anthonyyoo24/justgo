import { act, renderHook } from '@testing-library/react-native';
import {
  Dimensions,
  Keyboard,
  type KeyboardEvent,
  type LayoutChangeEvent,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import { withTiming } from 'react-native-reanimated';
import { useDayReflectionKeyboard } from './useDayReflectionKeyboard';

jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<object>('react-native-reanimated'),
  withTiming: jest.fn((to: number) => to),
}));

const layout = (height: number) =>
  ({
    nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
  }) as LayoutChangeEvent;

const opening = (screenY: number) =>
  ({
    duration: 250,
    easing: 'keyboard',
    isEventFromThisApp: true,
    startCoordinates: { screenX: 0, screenY: 844, height: 0, width: 390 },
    endCoordinates: { screenX: 0, screenY, height: 844 - screenY, width: 390 },
  }) as KeyboardEvent;

async function setup(reduceMotion = false) {
  const listeners = new Map<string, (event?: KeyboardEvent) => void>();
  const remove = jest.fn();
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
  jest.spyOn(Keyboard, 'addListener').mockImplementation((name, callback) => {
    listeners.set(name, callback as (event?: KeyboardEvent) => void);
    return { remove };
  });
  const hook = await renderHook(
    ({ id }: { id: string | null }) =>
      useDayReflectionKeyboard(id, reduceMotion),
    { initialProps: { id: 'last-attempt' as string | null } },
  );
  return { ...hook, listeners, remove };
}

afterEach(() => jest.restoreAllMocks());

it('never scrolls the list on iOS, where the rising sheet keeps the form in view', async () => {
  const frame = jest.spyOn(global, 'requestAnimationFrame');
  const { result, listeners } = await setup();
  const scrollTo = jest.fn();
  const measureInWindow = jest.fn(
    (callback: (x: number, y: number, width: number, height: number) => void) =>
      callback(0, 400, 340, 132),
  );
  result.current.scrollRef.current = {
    scrollTo,
    measureInWindow,
  } as unknown as ScrollViewInstance;
  result.current.editorRef.current = {
    measureInWindow,
  } as unknown as ViewInstance;
  // A scroll after the keyboard settled read as a second, late move.
  await act(() => {
    result.current.revealEditor();
    result.current.onViewportLayout(layout(200));
    listeners.get('keyboardWillShow')!(opening(500));
    listeners.get('keyboardDidShow')!();
  });
  expect(frame).not.toHaveBeenCalled();
  expect(measureInWindow).not.toHaveBeenCalled();
  expect(scrollTo).not.toHaveBeenCalled();
});

it('reports the list height and tracks the keyboard only while editing', async () => {
  const { result, listeners, rerender, remove, unmount } = await setup();
  await act(() => result.current.onViewportLayout(layout(240)));
  expect(result.current.viewportHeight).toBe(240);
  await act(() => listeners.get('keyboardWillShow')!(opening(500)));
  expect(result.current.keyboardVisible).toBe(true);
  await act(() => listeners.get('keyboardDidHide')!());
  expect(result.current.keyboardVisible).toBe(false);
  await act(() => listeners.get('keyboardDidShow')!());
  expect(result.current.keyboardVisible).toBe(true);
  await rerender({ id: null });
  expect(result.current.keyboardVisible).toBe(false);
  await unmount();
  expect(remove).toHaveBeenCalledTimes(4);
});

it('supports browser keyboard adapters without a visibility API', async () => {
  const visible = Object.getOwnPropertyDescriptor(Keyboard, 'isVisible');
  Object.defineProperty(Keyboard, 'isVisible', {
    configurable: true,
    value: undefined,
  });
  try {
    const hook = await renderHook(() =>
      useDayReflectionKeyboard('attempt', true),
    );
    expect(hook.result.current.keyboardVisible).toBe(false);
    await hook.unmount();
  } finally {
    if (visible) Object.defineProperty(Keyboard, 'isVisible', visible);
    else Reflect.deleteProperty(Keyboard, 'isVisible');
  }
});

it("lifts the sheet on the keyboard's curve and drops it on the keyboard's way down", async () => {
  const timing = jest.mocked(withTiming);
  timing.mockClear();
  const { result, listeners, rerender } = await setup();
  const window = Dimensions.get('window').height;
  expect(result.current.sheetLifted).toBe(false);
  await act(() => listeners.get('keyboardWillShow')!(opening(500)));
  expect(result.current.keyboardInset).toBe(window - 500);
  expect(result.current.keyboardLift.get()).toBe(window - 500);
  expect(result.current.sheetLifted).toBe(true);
  expect(timing).toHaveBeenCalledTimes(1);
  const rise = timing.mock.calls[0]![1]!;
  expect(rise.duration).toBe(440);
  // A phone recording showed the keyboard 58% up after 55ms and 82% after
  // 105ms, and the sheet rises the same way.
  const curve = rise.easing as (t: number) => number;
  expect(curve(55 / 440)).toBeCloseTo(0.58, 1);
  expect(curve(105 / 440)).toBeCloseTo(0.82, 1);
  // The same frame again changes nothing.
  await act(() => listeners.get('keyboardWillShow')!(opening(500)));
  expect(timing).toHaveBeenCalledTimes(1);
  // Closing the editor leaves the sheet on the keyboard until it starts down.
  await rerender({ id: null });
  expect(result.current.keyboardVisible).toBe(false);
  expect(result.current.sheetLifted).toBe(true);
  expect(result.current.keyboardLift.get()).toBe(window - 500);
  await act(() => listeners.get('keyboardWillHide')!(opening(844)));
  expect(result.current.keyboardInset).toBe(0);
  expect(result.current.keyboardLift.get()).toBe(0);
  expect(result.current.sheetLifted).toBe(false);
  expect(timing).toHaveBeenCalledTimes(2);
  expect(timing).toHaveBeenLastCalledWith(
    0,
    expect.objectContaining({ duration: 230 }),
  );
  // A keyboard that appears without animating lifts the sheet without one.
  await act(() =>
    listeners.get('keyboardWillShow')!({ ...opening(520), duration: 0 }),
  );
  expect(result.current.keyboardLift.get()).toBe(window - 520);
  // And one that hides without animating drops it without one.
  await act(() =>
    listeners.get('keyboardWillHide')!({ ...opening(844), duration: 0 }),
  );
  expect(result.current.keyboardLift.get()).toBe(0);
  expect(timing).toHaveBeenCalledTimes(2);
});

it('lifts and drops the sheet at once under Reduce Motion', async () => {
  const { result, listeners } = await setup(true);
  jest.mocked(withTiming).mockClear();
  await act(() => listeners.get('keyboardWillShow')!(opening(500)));
  expect(result.current.keyboardInset).toBe(
    Dimensions.get('window').height - 500,
  );
  expect(result.current.sheetLifted).toBe(true);
  expect(withTiming).not.toHaveBeenCalled();
  await act(() => listeners.get('keyboardWillHide')!(opening(844)));
  expect(result.current.keyboardInset).toBe(0);
  expect(result.current.keyboardLift.get()).toBe(0);
  expect(result.current.sheetLifted).toBe(false);
  expect(withTiming).not.toHaveBeenCalled();
});
