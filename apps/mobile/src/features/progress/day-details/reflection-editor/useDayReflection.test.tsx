import {
  act,
  fireEvent,
  render,
  renderHook,
  waitFor,
} from '@testing-library/react-native';
import type { ReactElement, RefObject } from 'react';
import { Platform, Pressable, StyleSheet, type TextInput } from 'react-native';
import { AccountRepository } from '../../../../data/activity/repository';
import {
  MemoryStorage,
  owner,
  today,
  zone,
  attempt,
  deferred,
} from '../../../../../test-support/journal';
import { themes } from '../../../../theme/palettes';
import { useDayReflection } from './useDayReflection';
import {
  ConnectedDayReflectionEditor,
  DayReflectionEditor,
} from './DayReflectionEditor';
import { ReflectionController } from '../../../reflections/controller';
import { DayReflectionViewport } from '../useDayReflectionKeyboard';

jest.mock('expo-crypto', () => ({
  randomUUID: () => '30000000-0000-4000-8000-000000000001',
}));
jest.mock('../../../../platform/motion/motion', () => ({
  useReduceMotion: () => false,
}));
const mockFeedback = jest.fn();
jest.mock('../../../../platform/haptics/haptics', () => ({
  useHapticFeedback: () => mockFeedback,
}));

let repository: AccountRepository;
let storage: MemoryStorage;
beforeEach(async () => {
  mockFeedback.mockClear();
  storage = new MemoryStorage();
  repository = new AccountRepository({
    accountId: owner,
    storage,
    today,
    timeZone: zone,
  });
  repository.setEnvironment({ active: true, online: false });
  await repository.hydrate();
  await repository.adoptAttempt(attempt());
});
afterEach(() => {
  storage.blocked?.resolve();
  repository.dispose();
});

it('keeps typing and dirty-close state inside the editor without rendering its screen owner', async () => {
  const ownerRender = jest.fn();
  const leave = jest.fn();
  function Fixture() {
    ownerRender();
    const flow = useDayReflection(repository);
    return (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open"
          onPress={() => flow.edit(attempt())}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reveal"
          onPress={flow.onEditorOpened}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Leave"
          onPress={() => flow.beforeClose(leave)}
        />
        {flow.editor}
      </>
    );
  }
  const screen = await render(<Fixture />);
  await fireEvent.press(screen.getByRole('button', { name: 'Open' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Reveal' }));
  ownerRender.mockClear();
  await fireEvent.changeText(
    screen.getByLabelText('Add reflection. Your day reflection'),
    'Disposable draft',
  );
  expect(
    screen.getByLabelText('Add reflection. Your day reflection').props.value,
  ).toBe('Disposable draft');
  await fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
  expect(screen.getByText('Leave your reflection?')).toBeTruthy();
  expect(ownerRender).not.toHaveBeenCalled();
  expect(leave).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Keep editing' }));
  expect(
    screen.getByLabelText('Add reflection. Your day reflection').props.value,
  ).toBe('Disposable draft');
  expect(ownerRender).not.toHaveBeenCalled();
  await screen.unmount();
});

it('keeps editing on a tap outside the leave dialog, and not while it saves', async () => {
  const leave = jest.fn();
  function Fixture() {
    const flow = useDayReflection(repository);
    return (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open"
          onPress={() => flow.edit(attempt())}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reveal"
          onPress={flow.onEditorOpened}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Leave"
          onPress={() => flow.beforeClose(leave)}
        />
        {flow.editor}
      </>
    );
  }
  const screen = await render(<Fixture />);
  const tapOutside = () =>
    fireEvent(
      screen.getByTestId('leave-reflection-scrim', {
        includeHiddenElements: true,
      }),
      'responderRelease',
    );
  await fireEvent.press(screen.getByRole('button', { name: 'Open' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Reveal' }));
  await fireEvent.changeText(
    screen.getByLabelText('Add reflection. Your day reflection'),
    'Unsent draft',
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
  expect(screen.getByText('Leave your reflection?')).toBeTruthy();
  // A tap outside does what Keep editing does.
  await tapOutside();
  expect(screen.queryByText('Leave your reflection?')).toBeNull();
  expect(
    screen.getByLabelText('Add reflection. Your day reflection').props.value,
  ).toBe('Unsent draft');
  expect(leave).not.toHaveBeenCalled();
  // While the save runs, a tap outside leaves the dialog alone.
  await fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
  const save = deferred<void>();
  const submit = repository.submitReflection.bind(repository);
  jest
    .spyOn(repository, 'submitReflection')
    .mockImplementationOnce(async (...args) => {
      await save.promise;
      return submit(...args);
    });
  await fireEvent.press(
    screen.getByRole('button', { name: 'Save Reflection' }),
  );
  await waitFor(() =>
    expect(repository.submitReflection).toHaveBeenCalledTimes(1),
  );
  await tapOutside();
  expect(screen.getByText('Leave your reflection?')).toBeTruthy();
  await act(async () => save.resolve());
  await screen.unmount();
});

it.each(['android', 'web'] as const)(
  'retains the native placeholder on %s without a duplicate visible hint',
  async (platform) => {
    const os = jest.replaceProperty(Platform, 'OS', platform);
    const controller = new ReflectionController(
      repository,
      attempt().id,
      () => {},
    );
    try {
      const screen = await render(
        <DayReflectionEditor
          controller={controller}
          state={controller.getSnapshot()}
          adding={false}
          onKeepEditing={() => {}}
        />,
      );
      const input = screen.getByLabelText(
        'Edit reflection. Your day reflection',
      );
      expect(input.props.placeholder).toBe('What stood out to you?');
      expect(input.props.placeholderTextColor).toBe(
        themes.dark.colors.mutedText,
      );
      expect(
        screen.queryByText('What stood out to you?', {
          includeHiddenElements: true,
        }),
      ).toBeNull();
      await screen.unmount();
    } finally {
      controller.dispose();
      os.restore();
    }
  },
);

it('opens an already durable row despite blocked storage and focuses once after the reveal', async () => {
  const screen = await renderHook(() => useDayReflection(repository));
  const writes = storage.writes.length;
  const adopt = jest.spyOn(repository, 'adoptAttempt');
  storage.blocked = deferred<void>();
  await act(() => screen.result.current.edit(attempt()));
  expect(screen.result.current.editingId).toBe(attempt().id);
  expect(adopt).not.toHaveBeenCalled();
  expect(storage.writes).toHaveLength(writes);
  const editor = screen.result.current.editor as ReactElement<{
    inputRef: RefObject<TextInput | null>;
    inputReady: boolean;
  }>;
  expect(editor.props.inputReady).toBe(false);
  const focus = jest.fn();
  editor.props.inputRef.current = { focus } as unknown as TextInput;
  expect(focus).not.toHaveBeenCalled();
  await act(() => {
    screen.result.current.onEditorOpened();
    screen.result.current.onEditorOpened();
  });
  expect(focus).toHaveBeenCalledTimes(1);
  expect((screen.result.current.editor as typeof editor).props.inputReady).toBe(
    true,
  );
  await screen.unmount();
  adopt.mockRestore();
});

it.each(['', 'Existing synthetic QA reflection.'])(
  'prepares saved text in its real input while staging an empty form, retaining %s',
  async (initialText) => {
    // A rep with saved writing opens as Edit, one without it as Add.
    const field = initialText
      ? 'Edit reflection. Your day reflection'
      : 'Add reflection. Your day reflection';
    const source = {
      ...attempt(),
      reflection: initialText
        ? { feeling: null, text: initialText, revision: 1 }
        : null,
    };
    await repository.adoptAttempt(source);
    function Fixture() {
      const flow = useDayReflection(repository);
      return (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open"
            onPress={() => flow.edit(source)}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reveal completed"
            onPress={flow.onEditorOpened}
          />
          {flow.editor}
        </>
      );
    }
    const screen = await render(<Fixture />);
    await fireEvent.press(screen.getByRole('button', { name: 'Open' }));
    if (initialText) {
      expect(screen.getByLabelText(field).props.value).toBe(initialText);
      expect(
        screen.queryByTestId('reflection-editor-measurement', {
          includeHiddenElements: true,
        }),
      ).toBeNull();
      // An early tap/clear must keep this mounted input through the reveal.
      await fireEvent.changeText(screen.getByLabelText(field), '');
      expect(screen.getByLabelText(field).props.value).toBe('');
      await fireEvent.changeText(screen.getByLabelText(field), initialText);
    } else {
      expect(screen.queryByLabelText(field)).toBeNull();
      expect(
        screen.getByTestId('reflection-editor-measurement', {
          includeHiddenElements: true,
        }),
      ).toBeTruthy();
    }
    await fireEvent.press(
      screen.getByRole('button', { name: 'Reveal completed' }),
    );
    expect(screen.getByLabelText(field).props.value).toBe(initialText);
    if (!initialText) {
      // Keep the same Text hint through native input mounting: UILabel's
      // placeholder baseline differs from the lightweight Text preview.
      const hint = () =>
        screen.getByText('What stood out to you?', {
          includeHiddenElements: true,
        });
      expect(hint().props.pointerEvents).toBe('none');
      expect(hint().props['aria-hidden']).toBe(true);
      expect(screen.queryByText('What stood out to you?')).toBeNull();
      // The field's name starts with the box's visible label (WCAG label in name).
      const boxLabel = screen.getByText('Add reflection', {
        includeHiddenElements: true,
      });
      expect(boxLabel.props['aria-hidden']).toBe(true);
      expect(
        screen.getByLabelText(/^Add reflection\. /).props.accessibilityLabel,
      ).toBe(field);
      expect(screen.getByLabelText(field).props.placeholder).toBe(
        'What stood out to you?',
      );
      expect(screen.getByLabelText(field).props.placeholderTextColor).toBe(
        'transparent',
      );
      await fireEvent.changeText(
        screen.getByLabelText(field),
        'Synthetic typed reflection.',
      );
      expect(
        screen.queryByText('What stood out to you?', {
          includeHiddenElements: true,
        }),
      ).toBeNull();
      expect(screen.getByLabelText(field).props.value).toBe(
        'Synthetic typed reflection.',
      );
      await fireEvent.changeText(screen.getByLabelText(field), '');
      expect(hint()).toBeTruthy();
    } else {
      expect(
        screen.getByText('Edit reflection', { includeHiddenElements: true }),
      ).toBeTruthy();
      expect(
        screen.queryByText('What stood out to you?', {
          includeHiddenElements: true,
        }),
      ).toBeNull();
    }
    expect(
      screen.queryByTestId('reflection-editor-measurement', {
        includeHiddenElements: true,
      }),
    ).toBeNull();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Cancel reflection' }),
    );
    expect(screen.queryByLabelText(field)).toBeNull();
    await screen.unmount();
  },
);

it('allows clean close/reopen while pruning is pending and ignores the old session’s failure', async () => {
  const pruning = deferred<void>();
  const pin = jest
    .spyOn(repository, 'setFlowAttempt')
    .mockImplementationOnce((id) => {
      repository.store.setState({ flowAttemptId: id });
      return pruning.promise;
    });
  const screen = await renderHook(() => useDayReflection(repository));
  await act(() => screen.result.current.edit(attempt()));
  expect(screen.result.current.editingId).toBe(attempt().id);
  const closed = jest.fn();
  await act(() => screen.result.current.beforeClose(closed));
  expect(closed).toHaveBeenCalledTimes(1);
  expect(screen.result.current.editingId).toBeNull();
  await act(() => screen.result.current.edit(attempt()));
  expect(screen.result.current.editingId).toBe(attempt().id);
  await act(async () => {
    pruning.reject(new Error('Pruning unavailable'));
    await pruning.promise.catch(() => {});
  });
  expect(screen.result.current.error).toBeNull();
  await screen.unmount();
  pin.mockRestore();
});

it('ignores a late reveal callback after clean close and for an inactive account', async () => {
  const screen = await renderHook(() => useDayReflection(repository));
  await act(() => screen.result.current.edit(attempt()));
  await waitFor(() => expect(screen.result.current.editor).not.toBeNull());
  const editor = screen.result.current.editor as ReactElement<{
    inputRef: RefObject<TextInput | null>;
  }>;
  const focus = jest.fn();
  editor.props.inputRef.current = { focus } as unknown as TextInput;
  const late = screen.result.current.onEditorOpened;
  await act(() => screen.result.current.beforeClose(() => {}));
  expect(screen.result.current.editingId).toBeNull();
  await act(late);
  expect(focus).not.toHaveBeenCalled();
  await act(() => screen.result.current.edit(attempt()));
  await waitFor(() => expect(screen.result.current.editor).not.toBeNull());
  await act(() => repository.setEnvironment({ active: false, online: false }));
  await act(() => screen.result.current.onEditorOpened());
  expect(focus).not.toHaveBeenCalled();
  await screen.unmount();
});

it('does not mount an editor when the account deactivates during older-row adoption', async () => {
  const adoption = deferred<void>();
  const adopt = jest
    .spyOn(repository, 'adoptAttempt')
    .mockReturnValueOnce(adoption.promise);
  const screen = await renderHook(() => useDayReflection(repository));
  await act(() => screen.result.current.edit(attempt(2)));
  await waitFor(() => expect(adopt).toHaveBeenCalled());
  await act(() => repository.setEnvironment({ active: false, online: false }));
  await act(async () => {
    adoption.resolve();
    await adoption.promise;
  });
  expect(screen.result.current.editor).toBeNull();
  expect(repository.store.getState().flowAttemptId).toBeNull();
  await screen.unmount();
  adopt.mockRestore();
});

it('adds and changes the feeling from the faces above the writing, as board AF2 does', async () => {
  await repository.submitReflection(
    attempt().id,
    '30000000-0000-4000-8000-000000000002',
    { text: 'Saved writing' },
  );
  const finished = jest.fn();
  let ids = 2;
  const open = () => {
    const controller = new ReflectionController(
      repository,
      attempt().id,
      finished,
      { id: () => `30000000-0000-4000-8000-00000000000${++ids}` },
    );
    controller.connect();
    return controller;
  };
  let controller = open();
  const editor = () => (
    <ConnectedDayReflectionEditor
      controller={controller}
      adding={false}
      onKeepEditing={() => {}}
    />
  );
  const screen = await render(editor());
  expect(screen.getByTestId('day-feeling-choices').props).toMatchObject({
    accessibilityRole: 'radiogroup',
    accessibilityLabel: 'How did it feel?',
  });
  expect(screen.getAllByRole('radio')).toHaveLength(5);
  expect(screen.queryAllByRole('radio', { checked: true })).toHaveLength(0);
  expect(screen.queryByTestId('feeling-ring')).toBeNull();
  expect(
    screen.getByRole('button', { name: 'Save reflection' }),
  ).toBeDisabled();
  await fireEvent.press(
    screen.getByRole('radio', { name: 'A little bit better' }),
  );
  expect(
    screen.getByRole('radio', { name: 'A little bit better' }),
  ).toBeChecked();
  // Board AF2 rings the chosen face with no glow.
  expect(
    StyleSheet.flatten(screen.getByTestId('feeling-ring').props.style)
      .boxShadow,
  ).toBeUndefined();
  // A changed face ticks, as it does on the Reflection page.
  expect(mockFeedback.mock.calls).toEqual([['selection']]);
  await fireEvent.press(
    screen.getByRole('button', { name: 'Save reflection' }),
  );
  await waitFor(() => expect(finished).toHaveBeenCalledTimes(1));
  expect(repository.getAttempt(attempt().id)?.reflection).toMatchObject({
    feeling: 'a_little_better',
    text: 'Saved writing',
  });
  controller.dispose();
  // Reopened, the saved face is chosen and can change to another.
  controller = open();
  await screen.rerender(editor());
  expect(
    screen.getByRole('radio', { name: 'A little bit better' }),
  ).toBeChecked();
  mockFeedback.mockClear();
  await fireEvent.press(screen.getByRole('radio', { name: 'A lot worse' }));
  expect(screen.getByRole('radio', { name: 'A lot worse' })).toBeChecked();
  expect(mockFeedback.mock.calls).toEqual([['selection']]);
  expect(
    screen.getByRole('radio', { name: 'A little bit better' }),
  ).not.toBeChecked();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Save reflection' }),
  );
  await waitFor(() => expect(finished).toHaveBeenCalledTimes(2));
  expect(repository.getAttempt(attempt().id)?.reflection).toMatchObject({
    feeling: 'a_lot_worse',
    text: 'Saved writing',
  });
  await screen.unmount();
  controller.dispose();
});

it('bounds long writing to leave room for measured actions and errors as the viewport shrinks', async () => {
  const controller = new ReflectionController(
    repository,
    attempt().id,
    () => {},
  );
  controller.setText('Disposable long reflection. '.repeat(100));
  const state = controller.getSnapshot();
  const renderEditor = (height: number) => (
    <DayReflectionViewport.Provider value={height}>
      <DayReflectionEditor
        controller={controller}
        state={state}
        adding={false}
        onKeepEditing={() => {}}
      />
    </DayReflectionViewport.Provider>
  );
  const screen = await render(renderEditor(400));
  const input = () =>
    screen.getByLabelText('Edit reflection. Your day reflection');
  expect(StyleSheet.flatten(input().props.style)).toMatchObject({
    minHeight: 84,
    maxHeight: 160,
  });
  // The edit box's border, padding, faces and labels take 132 points of
  // chrome: 44 around the writing and 88 for board AF2's faces row.
  await screen.rerender(renderEditor(380));
  expect(StyleSheet.flatten(input().props.style).maxHeight).toBe(156);
  await fireEvent(screen.getByTestId('day-reflection-actions'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 340, height: 86 } },
  });
  expect(StyleSheet.flatten(input().props.style).maxHeight).toBe(126);
  expect(126 + 86 + 132 + 36).toBe(380);
  await screen.rerender(renderEditor(180));
  expect(StyleSheet.flatten(input().props.style)).toMatchObject({
    minHeight: 49,
    maxHeight: 49,
  });
  expect(input().props.scrollEnabled).toBe(true);
  expect(input().props.value).toBe(state.text);
  expect(screen.getByRole('button', { name: 'Save reflection' })).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Cancel reflection' }),
  ).toBeTruthy();
  await screen.unmount();
  controller.dispose();
});

it('marks focus with the edit box ring alone, with no browser outline on the field, as boards D2E and D2EC do', async () => {
  function Fixture() {
    const flow = useDayReflection(repository);
    return (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open"
          onPress={() => flow.edit(attempt())}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reveal"
          onPress={flow.onEditorOpened}
        />
        {flow.editor}
      </>
    );
  }
  const screen = await render(<Fixture />);
  await fireEvent.press(screen.getByRole('button', { name: 'Open' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Reveal' }));
  const field = screen.getByLabelText('Add reflection. Your day reflection');
  expect(StyleSheet.flatten(field.props.style)).toMatchObject({
    outlineStyle: 'solid',
    outlineWidth: 0,
    fontSize: 14,
  });
});
