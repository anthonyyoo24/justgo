import type {
  KeyboardMetrics,
  LayoutChangeEvent,
  ScrollViewInstance,
  ViewInstance,
} from 'react-native';

// The hook picks its platform once at import, so it loads here as Android,
// with the renderer and React from the same module registry.
let modules!: {
  rn: typeof import('react-native');
  rntl: typeof import('@testing-library/react-native');
  hook: typeof import('./useDayReflectionKeyboard');
};
jest.isolateModules(() => {
  const rn = require('react-native') as typeof import('react-native');
  Object.defineProperty(rn.Platform, 'OS', {
    configurable: true,
    value: 'android',
  });
  modules = {
    rn,
    rntl: require('@testing-library/react-native') as typeof import('@testing-library/react-native'),
    hook: require('./useDayReflectionKeyboard') as typeof import('./useDayReflectionKeyboard'),
  };
});
const { act, renderHook } = modules.rntl;
const { Keyboard } = modules.rn;
const { useDayReflectionKeyboard } = modules.hook;

const layout = (height: number) =>
  ({
    nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
  }) as LayoutChangeEvent;
type Measured = (x: number, y: number, width: number, height: number) => void;
const content = { inner: 'content' };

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
afterEach(() => jest.restoreAllMocks());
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
    return { remove } as unknown as ReturnType<typeof Keyboard.addListener>;
  });
  const hook = await renderHook(
    ({ id }: { id: string | null }) =>
      useDayReflectionKeyboard(id, reduceMotion),
    { initialProps: { id: 'last-attempt' as string | null } },
  );
  const scrollTo = jest.fn();
  // editorTop is in the window. offset is where the list really is, which
  // the list reports through onScrollOffsetChange, sometimes late.
  const bounds = {
    listTop: 180,
    listHeight: 200,
    editorTop: 400,
    editorHeight: 132,
    offset: 900,
  };
  const measureEditor = jest.fn((_relative: unknown, callback: Measured) =>
    callback(
      0,
      bounds.editorTop - bounds.listTop + bounds.offset,
      340,
      bounds.editorHeight,
    ),
  );
  hook.result.current.scrollRef.current = {
    scrollTo,
    getInnerViewRef: () => content,
    measureInWindow: (callback: Measured) =>
      callback(0, bounds.listTop, 390, bounds.listHeight),
  } as unknown as ScrollViewInstance;
  hook.result.current.editorRef.current = {
    measureLayout: measureEditor,
  } as unknown as ViewInstance;
  /** The list is at y and reports it. Tests then place the form in the window. */
  const report = (y: number) => {
    bounds.offset = y;
    hook.result.current.onScrollOffsetChange(y);
  };
  await act(() => report(900));
  return {
    ...hook,
    bounds,
    scrollTo,
    measureEditor,
    report,
    listeners,
    remove,
  };
}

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

it('keeps the form above a keyboard that covers the list, and retries when the viewport shrinks', async () => {
  const { result, bounds, listeners, scrollTo } = await setup(true);
  // A keyboard that does not resize the window covers the list's bottom.
  bounds.listHeight = 500;
  jest
    .mocked(Keyboard.metrics)
    .mockReturnValue({ screenY: 500 } as KeyboardMetrics);
  await act(() => listeners.get('keyboardDidShow')!());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 944, animated: false });
  bounds.listHeight = 200;
  jest.mocked(Keyboard.metrics).mockReturnValue(undefined);
  await act(() => result.current.onViewportLayout(layout(200)));
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 1064, animated: false });
  expect(result.current.viewportHeight).toBe(200);
});

// #640: a browser reports a programmatic scroll late. A second reveal that
// added its measurement to the old offset stopped short of the actions.
it('reveals from the form position in the list when the list reports its scroll late', async () => {
  const { result, bounds, listeners, scrollTo } = await setup(true);
  await act(() => listeners.get('keyboardDidShow')!());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 1064, animated: false });
  // The list is now at 1064, but its scroll report has not arrived.
  bounds.offset = 1064;
  bounds.editorTop -= 1064 - 900;
  bounds.listHeight = 160;
  await act(() => result.current.onViewportLayout(layout(160)));
  await flushFrame();
  // The actions end 12 above the list's new bottom: 1120 + 132 - (160 - 12).
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 1104, animated: false });
});

it('keeps visible forms still and permits manual scrolling, then reveals on refocus', async () => {
  const { result, bounds, scrollTo, report } = await setup(true);
  bounds.editorTop = 200;
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).not.toHaveBeenCalled();
  await act(() => report(850));
  expect(scrollTo).not.toHaveBeenCalled();
  expect(frames.size).toBe(0);
  bounds.editorTop = 400;
  // Focusing an input while the keyboard is already present has no show event.
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 1014, animated: false });
});

it('brings a form above the viewport down and clamps offsets at zero', async () => {
  const { result, bounds, scrollTo, report } = await setup();
  bounds.editorTop = 100;
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 808, animated: true });
  await act(() => report(0));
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
    const { result, measureEditor, scrollTo, rerender, unmount, report } =
      await setup();
    let finish: Measured | undefined;
    measureEditor.mockImplementation((_relative, callback) => {
      finish = callback;
    });
    await act(() => result.current.revealEditor());
    await flushFrame();
    if (action === 'switch') await rerender({ id: 'other-attempt' });
    else if (action === 'close') await rerender({ id: null });
    else if (action === 'scroll')
      await act(() => {
        result.current.cancelReveal();
        report(1000);
      });
    else await unmount();
    await act(() => finish!(0, 1120, 340, 132));
    expect(scrollTo).not.toHaveBeenCalled();
  },
);

it('cleans up listeners and ignores focus/layout without an active editor', async () => {
  const { result, listeners, scrollTo, rerender, remove, unmount } =
    await setup();
  await rerender({ id: null });
  await act(() => {
    result.current.revealEditor();
    result.current.onViewportLayout(layout(200));
    listeners.get('keyboardDidShow')!();
  });
  expect(frames.size).toBe(0);
  expect(scrollTo).not.toHaveBeenCalled();
  expect(result.current.keyboardVisible).toBe(false);
  await unmount();
  expect(remove).toHaveBeenCalledTimes(listeners.size);
});

it('resets the old day offset when a new list mounts at the top', async () => {
  const { result, bounds, scrollTo } = await setup(true);
  const nextList = result.current.scrollRef.current;
  await act(() => result.current.attachScrollView(null));
  await act(() => result.current.attachScrollView(nextList));
  bounds.offset = 0;
  bounds.editorTop = 400;
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 164, animated: false });
});

it('coalesces focus, viewport and keyboard notifications into one post-layout measurement', async () => {
  const { result, listeners, measureEditor, scrollTo } = await setup(true);
  await act(() => {
    result.current.revealEditor();
    result.current.onViewportLayout(layout(200));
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
  const { result, measureEditor, scrollTo, report } = await setup(true);
  let finish: Measured | undefined;
  measureEditor.mockImplementation((_relative, callback) => {
    finish = callback;
  });
  await act(() => result.current.revealEditor());
  await flushFrame();
  await act(() => report(900));
  expect(frames.size).toBe(0);
  await act(() => finish!(0, 1120, 340, 132));
  expect(scrollTo).toHaveBeenCalledWith({ y: 1064, animated: false });
});

it('retries pending geometry after automatic focus scrolling without starting a scroll loop', async () => {
  const { result, bounds, measureEditor, scrollTo, report } = await setup(true);
  const finishes: Measured[] = [];
  measureEditor.mockImplementation((_relative, callback) => {
    finishes.push(callback);
  });
  await act(() => result.current.revealEditor());
  await flushFrame();
  expect(finishes).toHaveLength(1);
  await act(() => {
    report(950);
    report(960);
    bounds.editorTop = 340;
  });
  expect(frames.size).toBe(1);
  await act(() => finishes[0]!(0, 1120, 340, 132));
  expect(scrollTo).not.toHaveBeenCalled();
  await flushFrame();
  expect(finishes).toHaveLength(2);
  await act(() =>
    finishes[1]!(
      0,
      bounds.editorTop - bounds.listTop + bounds.offset,
      340,
      132,
    ),
  );
  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(scrollTo).toHaveBeenCalledWith({ y: 1064, animated: false });
  await act(() => {
    report(1064);
    report(1000);
  });
  expect(frames.size).toBe(0);
  expect(scrollTo).toHaveBeenCalledTimes(1);
});

it('relinquishes a queued reveal for explicit user scrolling and can reveal again on refocus', async () => {
  const { result, scrollTo, report } = await setup(true);
  await act(() => result.current.revealEditor());
  expect(frames.size).toBe(1);
  await act(() => {
    result.current.cancelReveal();
    report(850);
  });
  expect(frames.size).toBe(0);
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
  await flushFrame();
  expect(scrollTo).not.toHaveBeenCalled();
});

it('never lifts the sheet off iOS, where the window makes room for the keyboard', async () => {
  const { result, listeners, rerender } = await setup();
  await act(() => listeners.get('keyboardDidShow')!());
  expect(result.current.keyboardInset).toBe(0);
  expect(result.current.keyboardLift.get()).toBe(0);
  expect(result.current.sheetLifted).toBe(true);
  await rerender({ id: null });
  expect(result.current.sheetLifted).toBe(false);
});
