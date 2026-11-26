import { act, renderHook } from '@testing-library/react-native';
import {
  Dimensions,
  Keyboard,
  type KeyboardEvent,
  type LayoutChangeEvent,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import { useDayReflectionKeyboard } from './useDayReflectionKeyboard';

const layout = (height: number) =>
  ({
    nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
  }) as LayoutChangeEvent;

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
  const listeners = new Map<string, () => void>();
  const remove = jest.fn();
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
  jest.spyOn(Keyboard, 'metrics').mockReturnValue(undefined);
  jest.spyOn(Keyboard, 'addListener').mockImplementation((name, callback) => {
    listeners.set(name, callback as () => void);
    return { remove };
  });
  const hook = await renderHook(
    ({ id }: { id: string | null }) =>
      useDayReflectionKeyboard(id, reduceMotion),
    { initialProps: { id: 'last-attempt' as string | null } },
  );
  const scrollTo = jest.fn();
  // The list starts scrolled to 900, so an editor 1120 points down its
  // content sits 400 points down the window, below the list's bottom at 380.
  const bounds = {
    listTop: 180,
    listHeight: 200,
    editorY: 1120,
    editorHeight: 112,
  };
  const content = {} as ViewInstance;
  const measureEditor = jest.fn(
    (
      relativeTo: unknown,
      callback: (x: number, y: number, width: number, height: number) => void,
    ) => {
      expect(relativeTo).toBe(content);
      callback(0, bounds.editorY, 340, bounds.editorHeight);
    },
  );
  hook.result.current.scrollRef.current = {
    scrollTo,
    getInnerViewRef: () => content,
    measureInWindow: (
      callback: (x: number, y: number, width: number, height: number) => void,
    ) => callback(0, bounds.listTop, 390, bounds.listHeight),
  } as unknown as ScrollViewInstance;
  hook.result.current.editorRef.current = {
    measureLayout: measureEditor,
    // Window positions trail programmatic scrolls, so a reveal never reads one.
    measureInWindow: () => {
      throw new Error('measured the editor in the window');
    },
  } as unknown as ViewInstance;
  await act(() => hook.result.current.onScrollOffsetChange(900));
  return { ...hook, bounds, scrollTo, measureEditor, listeners, remove };
}

afterEach(() => jest.restoreAllMocks());

it.each([
  ['last', 1120],
  ['second-last', 1200],
  ['third-last', 1280],
])(
  'reveals the whole %s editor and actions without jumping to the end of the day',
  async (_position, y) => {
    const { result, bounds, listeners, scrollTo } = await setup();
    bounds.editorY = y as number;
    await act(() => listeners.get('keyboardDidShow')!());
    await flushFrame();
    // The actions end 16 above the keyboard.
    const expectedY = bounds.editorY + bounds.editorHeight + 16 - 200;
    expect(scrollTo).toHaveBeenLastCalledWith({ y: expectedY, animated: true });
    const movedTop = 180 + bounds.editorY - expectedY;
    expect(movedTop).toBeGreaterThanOrEqual(180 + 12);
    expect(movedTop + bounds.editorHeight).toBe(180 + 200 - 16);
    expect(result.current.keyboardVisible).toBe(true);
  },
);

it('retries fresh geometry when the keyboard and viewport settle in either order', async () => {
  const { result, bounds, listeners, scrollTo } = await setup(true);
  // On iOS the keyboard covers the list's bottom until the sheet lifts it out.
  bounds.listHeight = 500;
  result.current.coveredBottomRef.current = 180;
  await act(() => listeners.get('keyboardDidShow')!());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 928, animated: false });
  bounds.listHeight = 200;
  result.current.coveredBottomRef.current = 0;
  await act(() => result.current.onViewportLayout(layout(200)));
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 1048, animated: false });
  scrollTo.mockClear();
  await act(() => listeners.get('keyboardDidChangeFrame')!());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 1048, animated: false });
  expect(result.current.viewportHeight).toBe(200);
});

it('keeps visible forms still and permits manual scrolling, then reveals on refocus', async () => {
  const { result, bounds, scrollTo } = await setup(true);
  bounds.editorY = 920;
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).not.toHaveBeenCalled();
  await act(() => result.current.onScrollOffsetChange(700));
  expect(scrollTo).not.toHaveBeenCalled();
  expect(frames.size).toBe(0);
  // Focusing an input while the keyboard is already present has no show event.
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 848, animated: false });
});

it('brings a form above the viewport down and clamps offsets at zero', async () => {
  const { result, bounds, scrollTo } = await setup();
  bounds.editorY = 820;
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 808, animated: true });
  bounds.editorY = 5;
  await act(() => result.current.onScrollOffsetChange(100));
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
    measureEditor.mockImplementation((_content, callback) => {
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
    await act(() => finish!(0, 1120, 340, 112));
    expect(scrollTo).not.toHaveBeenCalled();
  },
);

it('cleans up listeners and ignores focus/layout without an active editor', async () => {
  const { result, listeners, scrollTo, rerender, remove, unmount } =
    await setup();
  await act(() => listeners.get('keyboardWillShow')!());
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
  expect(remove).toHaveBeenCalledTimes(6);
  expect(frames.size).toBe(0);
});

it('resets the old day offset when a new list mounts at the top', async () => {
  const { result, bounds, scrollTo } = await setup(true);
  const nextList = result.current.scrollRef.current;
  await act(() => result.current.attachScrollView(null));
  await act(() => result.current.attachScrollView(nextList));
  bounds.editorY = 220;
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 148, animated: false });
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
      getInnerViewRef: () => ({}),
      measureInWindow: (
        callback: (x: number, y: number, width: number, height: number) => void,
      ) => callback(0, 180, 390, 200),
    } as unknown as ScrollViewInstance;
    hook.result.current.editorRef.current = {
      measureLayout: (
        _content: unknown,
        callback: (x: number, y: number, width: number, height: number) => void,
      ) => callback(0, 220, 340, 112),
    } as unknown as ViewInstance;
    await act(() => hook.result.current.revealEditor());
    await flushFrame();
    expect(scrollTo).toHaveBeenCalledWith({ y: 148, animated: false });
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
    listeners.get('keyboardWillShow')!();
    listeners.get('keyboardDidShow')!();
  });
  expect(frames.size).toBe(1);
  expect(measureEditor).not.toHaveBeenCalled();
  await flushFrame();
  expect(measureEditor).toHaveBeenCalledTimes(1);
  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(scrollTo).toHaveBeenCalledWith({ y: 1048, animated: false });
});

it('does not discard a pending reveal for an unchanged scroll-end offset', async () => {
  const { result, measureEditor, scrollTo } = await setup(true);
  let finish:
    ((x: number, y: number, width: number, height: number) => void) | undefined;
  measureEditor.mockImplementation((_content, callback) => {
    finish = callback;
  });
  await act(() => result.current.revealEditor());
  await flushFrame();
  await act(() => result.current.onScrollOffsetChange(900));
  expect(frames.size).toBe(0);
  await act(() => finish!(0, 1120, 340, 112));
  expect(scrollTo).toHaveBeenCalledWith({ y: 1048, animated: false });
});

it('retries pending geometry after automatic focus scrolling without starting a scroll loop', async () => {
  const { result, measureEditor, scrollTo } = await setup(true);
  const finishes: Array<
    (x: number, y: number, width: number, height: number) => void
  > = [];
  measureEditor.mockImplementation((_content, callback) => {
    finishes.push(callback);
  });
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(finishes).toHaveLength(1);
  await act(() => {
    result.current.onScrollOffsetChange(950);
    result.current.onScrollOffsetChange(960);
  });
  expect(frames.size).toBe(1);
  await act(() => finishes[0]!(0, 1120, 340, 112));
  expect(scrollTo).not.toHaveBeenCalled();
  await flushFrame();
  expect(finishes).toHaveLength(2);
  await act(() => finishes[1]!(0, 1120, 340, 112));
  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(scrollTo).toHaveBeenCalledWith({ y: 1048, animated: false });
  await act(() => {
    result.current.onScrollOffsetChange(1048);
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
  expect(scrollTo).toHaveBeenCalledWith({ y: 1048, animated: false });
});

it('reveals from content positions when scroll events trail programmatic scrolls', async () => {
  const { result, bounds, listeners, scrollTo } = await setup();
  // Throttled scroll events last reported 500, while the list really sits
  // lower. The target comes from the editor's place in the content, so it is
  // the same wherever the stale report puts the list.
  await act(() => result.current.onScrollOffsetChange(500));
  bounds.editorY = 1120;
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 1048, animated: true });
  // Scroll events from that animation, and the sheet still growing, ask
  // again. The list is already on its way, so the animation is not restarted.
  await act(() => result.current.onScrollOffsetChange(1000));
  await act(() => result.current.onViewportLayout(layout(200)));
  await flushFrame();
  expect(scrollTo).toHaveBeenCalledTimes(1);
  // Once the keyboard settles, the position is sent again. It is harmless if
  // the list is there and lands the form if anything cut the animation short.
  await act(() => listeners.get('keyboardDidShow')!());
  await flushFrame();
  expect(scrollTo).toHaveBeenCalledTimes(2);
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 1048, animated: true });
});

it('sends a settled position even when the form already looks visible', async () => {
  const { result, bounds, scrollTo } = await setup();
  bounds.editorY = 920;
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).not.toHaveBeenCalled();
  await act(() => result.current.settleEditor());
  await flushFrame();
  expect(scrollTo).toHaveBeenCalledWith({ y: 900, animated: true });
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

it('hands the sheet the iOS keyboard frame and timing as the keyboard starts to move', async () => {
  const { result, listeners } = await setup();
  const window = Dimensions.get('window').height;
  const frame = (height: number, duration: number) =>
    ({
      duration,
      easing: 'keyboard',
      endCoordinates: {
        screenX: 0,
        screenY: window - height,
        width: 390,
        height,
      },
    }) as unknown as KeyboardEvent;
  const send = (name: string, event: KeyboardEvent) =>
    (listeners.get(name) as unknown as (event: KeyboardEvent) => void)(event);
  // A frame change before the keyboard is visible is the show's own echo.
  await act(() => send('keyboardWillChangeFrame', frame(336, 250)));
  expect(result.current.keyboardInset).toBe(0);
  await act(() => send('keyboardWillShow', frame(336, 250)));
  expect(result.current.keyboardVisible).toBe(true);
  expect(result.current.keyboardInset).toBe(336);
  expect(result.current.keyboardDuration).toBe(250);
  // A suggestion bar resizes the visible keyboard.
  jest.mocked(Keyboard.isVisible).mockReturnValue(true);
  await act(() => send('keyboardWillChangeFrame', frame(380, 100)));
  expect(result.current.keyboardInset).toBe(380);
  expect(result.current.keyboardDuration).toBe(100);
  // The sheet settles as the keyboard starts down, not after it is gone.
  await act(() => send('keyboardWillHide', frame(380, 250)));
  expect(result.current.keyboardVisible).toBe(false);
  expect(result.current.keyboardInset).toBe(0);
  expect(result.current.keyboardDuration).toBe(250);
});

// The sheet starts rising only after the next render, so the reveal that the
// show starts reads the cover the sheet predicts for this keyboard. With the
// old cover of 0 it moved too little and left a second scroll for later.
it('reveals with the cover the sheet predicts as the iOS keyboard starts to show', async () => {
  const { result, listeners, scrollTo } = await setup();
  const predict = jest.fn<number, [number]>(() => 50);
  result.current.predictCoverRef.current = predict;
  const window = Dimensions.get('window').height;
  const show = listeners.get('keyboardWillShow') as unknown as (
    event: KeyboardEvent,
  ) => void;
  await act(() =>
    show({
      duration: 250,
      easing: 'keyboard',
      endCoordinates: {
        screenX: 0,
        screenY: window - 336,
        width: 390,
        height: 336,
      },
    } as unknown as KeyboardEvent),
  );
  expect(predict).toHaveBeenCalledWith(336);
  expect(result.current.coveredBottomRef.current).toBe(50);
  await flushFrame();
  // 1120 + 112 + 16 - (200 - 50): the actions end 16 above the covered part.
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 1098, animated: true });
});
