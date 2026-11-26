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

let frames = new Map<number, Parameters<typeof requestAnimationFrame>[0]>();
beforeEach(() => {
  frames = new Map();
  let nextFrame = 0;
  jest.spyOn(global, 'requestAnimationFrame').mockImplementation((callback) => {
    const id = ++nextFrame;
    frames.set(id, callback);
    return id;
  });
  jest.spyOn(global, 'cancelAnimationFrame').mockImplementation((id) => {
    if (id !== null && id !== undefined) frames.delete(id);
  });
});
async function flushFrame() {
  const callbacks = [...frames.values()];
  frames.clear();
  await act(() => callbacks.forEach((callback) => callback(0)));
}

async function setup(reduceMotion = false) {
  const listeners = new Map<string, (event?: KeyboardEvent) => void>();
  const remove = jest.fn();
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
  jest.spyOn(Keyboard, 'metrics').mockReturnValue(undefined);
  jest.spyOn(Keyboard, 'addListener').mockImplementation((name, callback) => {
    listeners.set(name, callback as (event?: KeyboardEvent) => void);
    return { remove };
  });
  const hook = await renderHook(
    ({ id }: { id: string | null }) =>
      useDayReflectionKeyboard(id, reduceMotion),
    { initialProps: { id: 'last-attempt' as string | null } },
  );
  const scrollTo = jest.fn();
  const bounds = {
    listTop: 180,
    listHeight: 200,
    editorTop: 400,
    editorHeight: 132,
  };
  const measureEditor = jest.fn(
    (callback: (x: number, y: number, width: number, height: number) => void) =>
      callback(0, bounds.editorTop, 340, bounds.editorHeight),
  );
  hook.result.current.scrollRef.current = {
    scrollTo,
    measureInWindow: (
      callback: (x: number, y: number, width: number, height: number) => void,
    ) => callback(0, bounds.listTop, 390, bounds.listHeight),
  } as unknown as ScrollViewInstance;
  hook.result.current.editorRef.current = {
    measureInWindow: measureEditor,
  } as unknown as ViewInstance;
  await act(() => hook.result.current.onScrollOffsetChange(900));
  return { ...hook, bounds, scrollTo, measureEditor, listeners, remove };
}

afterEach(() => jest.restoreAllMocks());

it.each([
  ['last', 400],
  ['second-last', 480],
  ['third-last', 560],
])(
  'reveals the whole %s editor and actions without jumping to the end of the day',
  async (_position, top) => {
    const { result, bounds, listeners, scrollTo } = await setup();
    bounds.editorTop = top as number;
    await act(() => listeners.get('keyboardDidShow')!());
    await flushFrame();
    const expectedY =
      900 + bounds.editorTop + bounds.editorHeight - (180 + 200 - 12);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: expectedY, animated: true });
    const movedTop = bounds.editorTop - (expectedY - 900);
    expect(movedTop).toBeGreaterThanOrEqual(180 + 12);
    expect(movedTop + bounds.editorHeight).toBe(180 + 200 - 12);
    expect(result.current.keyboardVisible).toBe(true);
  },
);

it('scrolls with an opening keyboard toward the list size the sheet will settle at', async () => {
  const { result, bounds, listeners, scrollTo } = await setup();
  // The sheet still reaches the screen's bottom, and will give up 300 to fit
  // above the keyboard in the keyboard's own layout animation.
  bounds.listHeight = 700;
  bounds.editorTop = 500;
  const predict = jest.fn(() => 300);
  result.current.predictShrinkRef.current = predict;
  await act(() => listeners.get('keyboardWillShow')!(opening(500)));
  await flushFrame();
  expect(predict).toHaveBeenCalledWith(Dimensions.get('window').height - 500);
  // The form ends 12 above the list's final bottom, 180 + 700 - 300.
  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 964, animated: true });
  await act(() => result.current.onScrollOffsetChange(964));
  // Once settled, the list sits 80 higher and the form is already in view.
  bounds.listTop = 100;
  bounds.listHeight = 400;
  bounds.editorTop = 500 - 64 - 80;
  jest
    .spyOn(Keyboard, 'metrics')
    .mockReturnValue({ screenY: 500, height: 344, screenX: 0, width: 390 });
  await act(() => listeners.get('keyboardDidShow')!());
  await flushFrame();
  expect(scrollTo).toHaveBeenCalledTimes(1);
});

it('retries fresh geometry when the keyboard and viewport settle in either order', async () => {
  const { result, bounds, listeners, scrollTo } = await setup(true);
  bounds.listHeight = 500;
  jest
    .spyOn(Keyboard, 'metrics')
    .mockReturnValue({ screenY: 500, height: 344, screenX: 0, width: 390 });
  await act(() => listeners.get('keyboardDidShow')!());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 944, animated: false });
  bounds.listHeight = 200;
  await act(() => result.current.onViewportLayout(layout(200)));
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 1064, animated: false });
  scrollTo.mockClear();
  await act(() => listeners.get('keyboardDidChangeFrame')!());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 1064, animated: false });
  expect(result.current.viewportHeight).toBe(200);
});

it('keeps visible forms still and permits manual scrolling, then reveals on refocus', async () => {
  const { result, bounds, scrollTo } = await setup(true);
  bounds.editorTop = 200;
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).not.toHaveBeenCalled();
  await act(() => result.current.onScrollOffsetChange(850));
  expect(scrollTo).not.toHaveBeenCalled();
  expect(frames.size).toBe(0);
  bounds.editorTop = 400;
  // Focusing an input while the keyboard is already present has no show event.
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 1014, animated: false });
});

it.each([
  ['the keyboard settles', 'keyboardDidShow'],
  ['the keyboard opens', 'keyboardWillShow'],
] as const)(
  'keeps a form that ends inside the edge gap still when %s',
  async (_when, event) => {
    const { result, bounds, listeners, scrollTo } = await setup();
    // The actions end 4 above the list's bottom, inside the 12 gap but in view.
    bounds.editorTop = 180 + 200 - 4 - 132;
    await act(() => listeners.get(event)!(opening(700)));
    await flushFrame();
    expect(scrollTo).not.toHaveBeenCalled();
    // One point under the keyboard is hidden, so it scrolls to the full gap.
    bounds.editorTop += 5;
    await act(() => result.current.revealEditor());
    await flushFrame();
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 913, animated: true });
  },
);

it('keeps a form still that will end above the settled list as the keyboard opens', async () => {
  const { result, bounds, listeners, scrollTo } = await setup();
  bounds.listHeight = 700;
  // The list will end at 180 + 700 - 300 = 580; the form ends 6 above it.
  bounds.editorTop = 580 - 6 - 132;
  result.current.predictShrinkRef.current = () => 300;
  await act(() => listeners.get('keyboardWillShow')!(opening(500)));
  await flushFrame();
  expect(scrollTo).not.toHaveBeenCalled();
});

it('brings a form above the viewport down and clamps offsets at zero', async () => {
  const { result, bounds, scrollTo } = await setup();
  bounds.editorTop = 100;
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 808, animated: true });
  await act(() => result.current.onScrollOffsetChange(0));
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: true });
});

it('ignores zero measurements and starts oversized accessibility forms at the field', async () => {
  const { result, bounds, scrollTo } = await setup();
  bounds.editorHeight = 0;
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).not.toHaveBeenCalled();
  bounds.editorHeight = 300;
  bounds.listHeight = 0;
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).not.toHaveBeenCalled();
  bounds.listHeight = 200;
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 1108, animated: true });
});

it.each(['switch', 'close', 'scroll', 'unmount'] as const)(
  'fences late editor measurements after %s',
  async (action) => {
    const { result, measureEditor, scrollTo, rerender, unmount } =
      await setup();
    let finish:
      | ((x: number, y: number, width: number, height: number) => void)
      | undefined;
    measureEditor.mockImplementation((callback) => {
      finish = callback;
    });
    await act(() => result.current.revealEditor());
    await flushFrame();
    if (action === 'switch') await rerender({ id: 'other-attempt' });
    else if (action === 'close') await rerender({ id: null });
    else if (action === 'scroll')
      await act(() => {
        result.current.cancelReveal();
        result.current.onScrollOffsetChange(1000);
      });
    else await unmount();
    await act(() => finish!(0, 400, 340, 132));
    expect(scrollTo).not.toHaveBeenCalled();
  },
);

it('cleans up listeners and ignores focus/layout without an active editor', async () => {
  const { result, listeners, scrollTo, rerender, remove, unmount } =
    await setup();
  await act(() => listeners.get('keyboardWillShow')!(opening(500)));
  expect(result.current.keyboardVisible).toBe(true);
  await act(() => listeners.get('keyboardDidHide')!());
  expect(result.current.keyboardVisible).toBe(false);
  await rerender({ id: null });
  await act(() => {
    result.current.revealEditor();
    result.current.onViewportLayout(layout(200));
    listeners.get('keyboardDidShow')!();
  });
  expect(scrollTo).not.toHaveBeenCalled();
  expect(result.current.keyboardVisible).toBe(false);
  await unmount();
  expect(remove).toHaveBeenCalledTimes(5);
  expect(frames.size).toBe(0);
});

it('resets the old day offset when a new list mounts at the top', async () => {
  const { result, bounds, scrollTo } = await setup(true);
  const nextList = result.current.scrollRef.current;
  await act(() => result.current.attachScrollView(null));
  await act(() => result.current.attachScrollView(nextList));
  bounds.editorTop = 400;
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 164, animated: false });
});

it('supports browser keyboard adapters without native metrics or visibility APIs', async () => {
  const metrics = Object.getOwnPropertyDescriptor(Keyboard, 'metrics');
  const visible = Object.getOwnPropertyDescriptor(Keyboard, 'isVisible');
  Object.defineProperty(Keyboard, 'metrics', {
    configurable: true,
    value: undefined,
  });
  Object.defineProperty(Keyboard, 'isVisible', {
    configurable: true,
    value: undefined,
  });
  try {
    const hook = await renderHook(() =>
      useDayReflectionKeyboard('attempt', true),
    );
    const scrollTo = jest.fn();
    hook.result.current.scrollRef.current = {
      scrollTo,
      measureInWindow: (
        callback: (x: number, y: number, width: number, height: number) => void,
      ) => callback(0, 180, 390, 200),
    } as unknown as ScrollViewInstance;
    hook.result.current.editorRef.current = {
      measureInWindow: (
        callback: (x: number, y: number, width: number, height: number) => void,
      ) => callback(0, 400, 340, 132),
    } as unknown as ViewInstance;
    await act(() => hook.result.current.revealEditor());
    await flushFrame();
    expect(scrollTo).toHaveBeenCalledWith({ y: 164, animated: false });
    expect(hook.result.current.keyboardVisible).toBe(false);
    await hook.unmount();
  } finally {
    if (metrics) Object.defineProperty(Keyboard, 'metrics', metrics);
    else Reflect.deleteProperty(Keyboard, 'metrics');
    if (visible) Object.defineProperty(Keyboard, 'isVisible', visible);
    else Reflect.deleteProperty(Keyboard, 'isVisible');
  }
});

it('coalesces focus, viewport and keyboard notifications into one post-layout measurement', async () => {
  const { result, listeners, measureEditor, scrollTo } = await setup(true);
  await act(() => {
    result.current.revealEditor();
    result.current.onViewportLayout(layout(200));
    listeners.get('keyboardWillShow')!(opening(500));
    listeners.get('keyboardDidShow')!();
  });
  expect(frames.size).toBe(1);
  expect(measureEditor).not.toHaveBeenCalled();
  await flushFrame();
  expect(measureEditor).toHaveBeenCalledTimes(1);
  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(scrollTo).toHaveBeenCalledWith({ y: 1064, animated: false });
});

it('does not discard a pending reveal for an unchanged scroll-end offset', async () => {
  const { result, measureEditor, scrollTo } = await setup(true);
  let finish:
    ((x: number, y: number, width: number, height: number) => void) | undefined;
  measureEditor.mockImplementation((callback) => {
    finish = callback;
  });
  await act(() => result.current.revealEditor());
  await flushFrame();
  await act(() => result.current.onScrollOffsetChange(900));
  expect(frames.size).toBe(0);
  await act(() => finish!(0, 400, 340, 132));
  expect(scrollTo).toHaveBeenCalledWith({ y: 1064, animated: false });
});

it('retries pending geometry after automatic focus scrolling without starting a scroll loop', async () => {
  const { result, bounds, measureEditor, scrollTo } = await setup(true);
  const finishes: Array<
    (x: number, y: number, width: number, height: number) => void
  > = [];
  measureEditor.mockImplementation((callback) => {
    finishes.push(callback);
  });
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(finishes).toHaveLength(1);
  await act(() => {
    result.current.onScrollOffsetChange(950);
    result.current.onScrollOffsetChange(960);
    bounds.editorTop = 340;
  });
  expect(frames.size).toBe(1);
  await act(() => finishes[0]!(0, 400, 340, 132));
  expect(scrollTo).not.toHaveBeenCalled();
  await flushFrame();
  expect(finishes).toHaveLength(2);
  await act(() => finishes[1]!(0, bounds.editorTop, 340, 132));
  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(scrollTo).toHaveBeenCalledWith({ y: 1064, animated: false });
  await act(() => {
    result.current.onScrollOffsetChange(1064);
    result.current.onScrollOffsetChange(1000);
  });
  expect(frames.size).toBe(0);
  expect(scrollTo).toHaveBeenCalledTimes(1);
});

it('relinquishes a queued reveal for explicit user scrolling and can reveal again on refocus', async () => {
  const { result, scrollTo } = await setup(true);
  await act(() => result.current.revealEditor());
  expect(frames.size).toBe(1);
  await act(() => {
    result.current.cancelReveal();
    result.current.onScrollOffsetChange(850);
  });
  expect(frames.size).toBe(0);
  expect(cancelAnimationFrame).toHaveBeenCalledTimes(1);
  await flushFrame();
  expect(scrollTo).not.toHaveBeenCalled();
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).toHaveBeenCalledWith({ y: 1014, animated: false });
});

it('cancels its queued frame when the editor unmounts', async () => {
  const { result, scrollTo, unmount } = await setup();
  await act(() => result.current.revealEditor());
  expect(frames.size).toBe(1);
  await unmount();
  expect(frames.size).toBe(0);
  expect(cancelAnimationFrame).toHaveBeenCalledTimes(1);
  await flushFrame();
  expect(scrollTo).not.toHaveBeenCalled();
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

it('drops the sheet at once under Reduce Motion', async () => {
  const { result, listeners } = await setup(true);
  await act(() => listeners.get('keyboardWillShow')!(opening(500)));
  jest.mocked(withTiming).mockClear();
  await act(() => listeners.get('keyboardWillHide')!(opening(844)));
  expect(result.current.keyboardInset).toBe(0);
  expect(result.current.keyboardLift.get()).toBe(0);
  expect(result.current.sheetLifted).toBe(false);
  expect(withTiming).not.toHaveBeenCalled();
});
