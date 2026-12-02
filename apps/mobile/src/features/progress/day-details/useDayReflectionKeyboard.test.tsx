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

type Rect = [number, number, number, number];
type Measured = (callback: (...rect: Rect) => void) => void;
const inWindow = (rect: () => Rect) =>
  jest.fn<void, Parameters<Measured>>((callback) => callback(...rect()));

/** A list, open form, sheet top and sheet space with fixed window geometry. */
function attach(
  result: { current: ReturnType<typeof useDayReflectionKeyboard> },
  geometry: { list: () => Rect; form: Rect; sheetY: number; writingY?: number },
) {
  const scrollTo = jest.fn();
  const content = {};
  result.current.scrollRef.current = {
    scrollTo,
    measureInWindow: inWindow(geometry.list),
    getInnerViewRef: () => content,
  } as unknown as ScrollViewInstance;
  result.current.editorRef.current = {
    measureLayout: (
      _content: unknown,
      callback: (x: number, y: number, width: number, height: number) => void,
    ) => callback(...geometry.form),
  } as unknown as ViewInstance;
  const { writingY } = geometry;
  if (writingY !== undefined)
    result.current.writingRef.current = {
      measureLayout: (
        _content: unknown,
        callback: (x: number, y: number, width: number, height: number) => void,
      ) => callback(14, writingY, 318, 12),
    } as unknown as ViewInstance;
  result.current.spaceRef.current = {
    measureInWindow: inWindow(() => [0, 47, 390, 797]),
  } as unknown as ViewInstance;
  result.current.sheetTopRef.current = {
    measureInWindow: inWindow(() => [22, geometry.sheetY, 346, 150]),
  } as unknown as ViewInstance;
  return scrollTo;
}

it('scrolls on iOS as the keyboard starts up, by what the shrinking list cannot show', async () => {
  const frame = jest.spyOn(global, 'requestAnimationFrame');
  const { result, listeners } = await setup();
  // A tall sheet 11 below its top gap, its list 150 under the sheet's top.
  let list: Rect = [0, 220, 346, 590];
  const scrollTo = attach(result, {
    list: () => list,
    form: [0, 300, 346, 260],
    sheetY: 70,
  });
  jest
    .spyOn(Keyboard, 'metrics')
    .mockReturnValue({ screenX: 0, screenY: 500, width: 390, height: 344 });
  // Layout and focus while the keyboard rises never move the list.
  await act(() => {
    result.current.revealEditor();
    result.current.onViewportLayout(layout(400));
  });
  expect(scrollTo).not.toHaveBeenCalled();
  // Resting on the keyboard, the list shows 500 - (47 + 12) - 150 = 291, so
  // the form's bottom at 560 needs 560 - (291 - 12) = 281.
  await act(() => listeners.get('keyboardWillShow')!(opening(500)));
  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(scrollTo).toHaveBeenCalledWith({ y: 281, animated: true });
  expect(frame).not.toHaveBeenCalled();
  // Once the keyboard is up, a scroll that already arrived is not repeated.
  list = [0, 209, 346, 291];
  await act(() => {
    result.current.onScrollOffsetChange(281);
    listeners.get('keyboardDidShow')!();
  });
  expect(scrollTo).toHaveBeenCalledTimes(1);
});

it('finishes on iOS a scroll that fell short once the keyboard is up', async () => {
  const { result, listeners } = await setup();
  let list: Rect = [0, 220, 346, 590];
  const scrollTo = attach(result, {
    list: () => list,
    form: [0, 300, 346, 260],
    sheetY: 70,
  });
  jest
    .spyOn(Keyboard, 'metrics')
    .mockReturnValue({ screenX: 0, screenY: 500, width: 390, height: 344 });
  await act(() => listeners.get('keyboardWillShow')!(opening(500)));
  // The list stopped at 200 instead of 281.
  list = [0, 209, 346, 291];
  await act(() => {
    result.current.onScrollOffsetChange(200);
    listeners.get('keyboardDidShow')!();
  });
  expect(scrollTo).toHaveBeenCalledTimes(2);
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 281, animated: true });
});

// The feeling row made the open form taller than a short list (#716).
it.each([
  // Resting, the list shows 291. The 330 form cannot fit, so the faces scroll
  // off: its bottom at 630 needs 630 - (291 - 12) = 351, which keeps the
  // writing label at 388 in view.
  { height: 330, expected: 351 },
  // Even the writing and actions cannot fit, so the list starts at the label.
  { height: 500, expected: 388 - 12 },
])(
  'reveals a $height form too tall for the list from its writing',
  async ({ height, expected }) => {
    const { result, listeners } = await setup();
    const scrollTo = attach(result, {
      list: () => [0, 220, 346, 590],
      form: [0, 300, 346, height],
      sheetY: 70,
      writingY: 388,
    });
    await act(() => listeners.get('keyboardWillShow')!(opening(500)));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ y: expected, animated: true });
  },
);

it('leaves the list alone on iOS when the whole sheet rises with the form in view', async () => {
  const { result, listeners } = await setup();
  // A short sheet rises whole, keeping its 260 list above the keyboard.
  const scrollTo = attach(result, {
    list: () => [0, 550, 346, 260],
    form: [0, 40, 346, 200],
    sheetY: 400,
  });
  await act(() => {
    listeners.get('keyboardWillShow')!(opening(500));
    listeners.get('keyboardDidShow')!();
  });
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
