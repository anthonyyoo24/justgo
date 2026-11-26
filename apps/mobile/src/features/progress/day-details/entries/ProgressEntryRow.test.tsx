import { act, fireEvent, render, within } from '@testing-library/react-native';
import { Animated, StyleSheet, TextInput } from 'react-native';
import { AppearanceContext } from '../../../../platform/appearance/appearance';
import { themes } from '../../../../theme/palettes';
import type { ProgressEntry } from '../../types';
import { ProgressEntryRow } from './ProgressEntryRow';
import { SlidingEntryDetails } from './SlidingEntryDetails';

// Exercise measurement/orchestration with the browser driver; the paired native
// adapter has its own tests and recorded simulator frame verification.
jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../../test-support/svg'),
);
jest.mock('./useEntryMotion', () => jest.requireActual('./useEntryMotion.ts'));
jest.mock('../../../../platform/motion/motion', () => ({
  useReduceMotion: () => false,
}));

const savedEntry: ProgressEntry = {
  attemptId: '00000000-0000-4000-8000-000000000001',
  startedAt: '2026-09-18T13:15:00.000Z',
  timeZone: 'America/Toronto',
  instruction: 'Say hello to someone',
  venue: 'streets',
  reflectionStatus: 'none',
  feeling: null,
  reflectionText: null,
};

it('reports the summary height with row padding and updates a replaced measurement callback', async () => {
  const onSummaryHeightChange = jest.fn();
  const props = {
    entry: savedEntry,
    index: 0,
    expanded: false,
    onToggle: jest.fn(),
    reduceMotion: true,
    onSummaryHeightChange,
  };
  const screen = await render(<ProgressEntryRow {...props} />);
  const event = {
    nativeEvent: { layout: { x: 0, y: 13, width: 300, height: 80 } },
  };
  await fireEvent(screen.getByLabelText(/^Rep 1\./), 'layout', event);
  expect(onSummaryHeightChange).toHaveBeenLastCalledWith(113);
  const nextMeasurement = jest.fn();
  await screen.rerender(
    <ProgressEntryRow {...props} onSummaryHeightChange={nextMeasurement} />,
  );
  await fireEvent(screen.getByLabelText(/^Rep 1\./), 'layout', event);
  expect(nextMeasurement).toHaveBeenLastCalledWith(113);
  expect(onSummaryHeightChange).toHaveBeenCalledTimes(1);
  await screen.unmount();
});

it('opens Add from the title, ordinal, feeling and metadata with padded row coverage', async () => {
  const onEdit = jest.fn();
  const onToggle = jest.fn();
  const screen = await render(
    <ProgressEntryRow
      entry={savedEntry}
      index={0}
      expanded={false}
      onToggle={onToggle}
      onEdit={onEdit}
      reduceMotion
    />,
  );
  expect(screen.getByRole('button').props.hitSlop).toEqual({
    top: 12,
    bottom: 12,
  });
  for (const text of ['Say hello to someone', '1', 'No feeling yet', '9:15 AM'])
    await fireEvent.press(screen.getByText(text));
  expect(onEdit).toHaveBeenCalledTimes(4);
  expect(onToggle).not.toHaveBeenCalled();
});

it('slides the editor from zero height using the saved-reflection motion and collapses on close', async () => {
  const start = jest.fn();
  const stop = jest.fn();
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue({
    start,
    stop,
  } as unknown as ReturnType<typeof Animated.timing>);
  try {
    const props = {
      entry: savedEntry,
      index: 0,
      expanded: false,
      onToggle: jest.fn(),
      onEdit: jest.fn(),
      reduceMotion: false,
    };
    const screen = await render(<ProgressEntryRow {...props} />);
    timing.mockClear();
    await screen.rerender(
      <ProgressEntryRow
        {...props}
        expanded
        editor={<TextInput accessibilityLabel="Your day reflection" />}
      />,
    );
    const details = screen.getByTestId('sliding-entry-details');
    expect(details).toHaveStyle({ opacity: 0, height: 0 });
    await fireEvent(screen.getByTestId('entry-details-content'), 'layout', {
      nativeEvent: { layout: { height: 12 } },
    });
    expect(timing).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId('entry-details-content'), 'layout', {
      nativeEvent: { layout: { height: 144 } },
    });
    expect(timing).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({
        toValue: 1,
        duration: 240,
        useNativeDriver: false,
      }),
    );
    expect(start).toHaveBeenCalled();
    timing.mockClear();
    await fireEvent(screen.getByTestId('entry-details-content'), 'layout', {
      nativeEvent: { layout: { height: 144.2 } },
    });
    expect(timing).not.toHaveBeenCalled();
    await screen.rerender(<ProgressEntryRow {...props} />);
    expect(screen.queryByLabelText('Your day reflection')).toBeNull();
    expect(timing).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 0, duration: 230 }),
    );
    expect(stop).toHaveBeenCalled();
    expect(
      screen.getByTestId('sliding-entry-details', {
        includeHiddenElements: true,
      }),
    ).toHaveStyle({ pointerEvents: 'none' });
    await screen.unmount();
    expect(stop).toHaveBeenCalledTimes(4);
  } finally {
    timing.mockRestore();
  }
});

it('leaves closed Add rows unmounted and measures only the selected form before revealing', async () => {
  const parallel = jest.spyOn(Animated, 'parallel').mockReturnValue({
    start: jest.fn(),
    stop: jest.fn(),
  } as unknown as ReturnType<typeof Animated.parallel>);
  try {
    const props = {
      entry: savedEntry,
      index: 0,
      expanded: false,
      onToggle: jest.fn(),
      onEdit: jest.fn(),
      reduceMotion: false,
    };
    const screen = await render(<ProgressEntryRow {...props} />);
    expect(screen.queryByLabelText('Your day reflection')).toBeNull();
    expect(screen.queryByTestId('reflection-editor-measurement')).toBeNull();
    expect(
      screen.queryByTestId('entry-details-content', {
        includeHiddenElements: true,
      }),
    ).toBeNull();
    expect(
      screen.queryByTestId('reflection-editor-measurement', {
        includeHiddenElements: true,
      }),
    ).toBeNull();
    expect(parallel).not.toHaveBeenCalled();
    parallel.mockClear();
    await screen.rerender(
      <ProgressEntryRow
        {...props}
        editing
        editor={<TextInput accessibilityLabel="Your day reflection" />}
      />,
    );
    expect(parallel).not.toHaveBeenCalled();
    expect(screen.queryByTestId('reflection-action')).toBeNull();
    // The input's first identical native measurement must not restart the slide.
    await fireEvent(screen.getByTestId('entry-details-content'), 'layout', {
      nativeEvent: { layout: { height: 144 } },
    });
    expect(parallel).toHaveBeenCalledTimes(1);
    await fireEvent(screen.getByTestId('entry-details-content'), 'layout', {
      nativeEvent: { layout: { height: 144 } },
    });
    expect(parallel).toHaveBeenCalledTimes(1);
    await screen.unmount();
  } finally {
    parallel.mockRestore();
  }
});

it('releases a panel closed before its first layout and can reopen it', async () => {
  const onOpened = jest.fn();
  const screen = await render(
    <SlidingEntryDetails
      open
      reduceMotion
      contentKey="editor"
      onOpened={onOpened}
    >
      <TextInput accessibilityLabel="Your day reflection" />
    </SlidingEntryDetails>,
  );
  await screen.rerender(
    <SlidingEntryDetails open={false} reduceMotion contentKey="editor">
      <TextInput accessibilityLabel="Your day reflection" />
    </SlidingEntryDetails>,
  );
  expect(
    screen.queryByTestId('entry-details-content', {
      includeHiddenElements: true,
    }),
  ).toBeNull();
  expect(onOpened).not.toHaveBeenCalled();
  await screen.rerender(
    <SlidingEntryDetails
      open
      reduceMotion
      contentKey="editor"
      onOpened={onOpened}
    >
      <TextInput accessibilityLabel="Your day reflection" />
    </SlidingEntryDetails>,
  );
  await fireEvent(screen.getByTestId('entry-details-content'), 'layout', {
    nativeEvent: { layout: { height: 144 } },
  });
  expect(onOpened).toHaveBeenCalledTimes(1);
});

it('shows and closes the editor immediately with reduced motion', async () => {
  const timing = jest.spyOn(Animated, 'timing');
  try {
    const props = {
      entry: savedEntry,
      index: 0,
      onToggle: jest.fn(),
      onEdit: jest.fn(),
      reduceMotion: true,
    };
    const screen = await render(
      <ProgressEntryRow
        {...props}
        expanded
        editor={<TextInput accessibilityLabel="Your day reflection" />}
      />,
    );
    await fireEvent(screen.getByTestId('entry-details-content'), 'layout', {
      nativeEvent: { layout: { height: 144 } },
    });
    expect(screen.getByTestId('sliding-entry-details')).toHaveStyle({
      opacity: 1,
      height: 144,
      pointerEvents: 'auto',
    });
    await screen.rerender(<ProgressEntryRow {...props} expanded={false} />);
    expect(screen.queryByLabelText('Your day reflection')).toBeNull();
    expect(
      screen.queryByTestId('sliding-entry-details', {
        includeHiddenElements: true,
      }),
    ).toBeNull();
    expect(timing).not.toHaveBeenCalled();
  } finally {
    timing.mockRestore();
  }
});

it('keeps Edit visible while resizing from the saved reflection height', async () => {
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue({
    start: jest.fn(),
    stop: jest.fn(),
  } as unknown as ReturnType<typeof Animated.timing>);
  try {
    const props = {
      entry: {
        ...savedEntry,
        reflectionStatus: 'submitted' as const,
        reflectionText: 'A saved reflection.',
      },
      index: 0,
      expanded: true,
      onToggle: jest.fn(),
      onEdit: jest.fn(),
      reduceMotion: false,
    };
    const screen = await render(<ProgressEntryRow {...props} />);
    await fireEvent(screen.getByTestId('entry-details-content'), 'layout', {
      nativeEvent: { layout: { height: 84 } },
    });
    const height = timing.mock.calls[0]![0] as Animated.Value;
    const reveal = timing.mock.calls[1]![0] as Animated.Value;
    await act(() => {
      height.setValue(84);
      reveal.setValue(1);
    });
    timing.mockClear();
    await screen.rerender(
      <ProgressEntryRow
        {...props}
        editor={<TextInput accessibilityLabel="Your day reflection" />}
      />,
    );
    expect(screen.getByTestId('sliding-entry-details')).toHaveStyle({
      height: 84,
      opacity: 1,
    });
    await fireEvent(screen.getByTestId('entry-details-content'), 'layout', {
      nativeEvent: { layout: { height: 156 } },
    });
    expect(timing).toHaveBeenCalledWith(
      height,
      expect.objectContaining({ toValue: 156, duration: 240 }),
    );
    expect(timing).toHaveBeenLastCalledWith(
      reveal,
      expect.objectContaining({ toValue: 1, duration: 240 }),
    );
  } finally {
    timing.mockRestore();
  }
});

it('hides the row action while editing, as board D2E does, and keeps the row able to leave edit through a refresh', async () => {
  const onToggle = jest.fn();
  const props = {
    entry: savedEntry,
    index: 0,
    expanded: false,
    onToggle,
    onEdit: jest.fn(),
    reduceMotion: true,
    editing: true,
  };
  const screen = await render(
    <ProgressEntryRow {...props} editor={<TextInput />} />,
  );
  for (const editor of [undefined, <TextInput key="restored" />]) {
    await screen.rerender(<ProgressEntryRow {...props} editor={editor} />);
    expect(screen.getByRole('button', { name: /Rep 1.*Cancel/ })).toHaveProp(
      'accessibilityState',
      { expanded: true },
    );
    expect(
      screen.queryByTestId('reflection-action', {
        includeHiddenElements: true,
      }),
    ).toBeNull();
    expect(
      within(screen.getByTestId('entry-metadata-row')).queryByText('Cancel'),
    ).toBeNull();
    expect(
      screen.queryByTestId('reflection-chevron', {
        includeHiddenElements: true,
      }),
    ).toBeNull();
    expect(screen.queryByText('Hide reflection')).toBeNull();
    expect(screen.queryByText('Add reflection')).toBeNull();
    expect(
      screen.queryByTestId('add-reflection-icon', {
        includeHiddenElements: true,
      }),
    ).toBeNull();
    await fireEvent.press(screen.getByRole('button'));
  }
  expect(onToggle).toHaveBeenCalledTimes(2);
  expect(props.onEdit).not.toHaveBeenCalled();
  await screen.rerender(<ProgressEntryRow {...props} editing={false} />);
  expect(screen.getByText('Add reflection')).toBeTruthy();
  expect(
    screen.getByTestId('add-reflection-icon', { includeHiddenElements: true }),
  ).toBeTruthy();
});

it.each(['America/Toronto', 'Europe/London'])(
  'aligns View/Hide without a leading pencil, retaining the Edit pencil (zone: %s)',
  async (timeZone) => {
    const props = {
      entry: {
        ...savedEntry,
        timeZone,
        reflectionStatus: 'submitted' as const,
        reflectionText: 'A saved reflection.',
      },
      index: 0,
      onToggle: jest.fn(),
      onEdit: jest.fn(),
      reduceMotion: true,
    };
    const screen = await render(
      <ProgressEntryRow {...props} expanded={false} />,
    );
    expect(screen.getByText('View reflection')).toBeTruthy();
    expect(
      screen
        .getByTestId('reflection-action')
        .queryAll((node) => node.props.testID === 'edit-reflection-pencil'),
    ).toHaveLength(0);
    // Board D2 draws a 14pt chevron on a 24 grid, 3 from its label.
    const chevron = screen.getByTestId('reflection-chevron', {
      includeHiddenElements: true,
    });
    expect([chevron.props.width, chevron.props.viewBox]).toEqual([
      14,
      '0 0 24 24',
    ]);
    expect(
      StyleSheet.flatten(screen.getByTestId('reflection-action').props.style)
        .gap,
    ).toBe(3);
    await screen.rerender(<ProgressEntryRow {...props} expanded />);
    expect(
      screen.getByRole('button', { name: /Rep 1.*Hide Reflection/ }),
    ).toBeTruthy();
    expect(
      screen
        .getByTestId('reflection-action')
        .queryAll((node) => node.props.testID === 'edit-reflection-pencil'),
    ).toHaveLength(0);
    expect(
      screen
        .getByRole('button', { name: 'Edit reflection' })
        .queryAll((node) => node.props.testID === 'edit-reflection-pencil')[0]!,
    ).toBeTruthy();
    expect(
      screen.getByTestId('reflection-chevron', { includeHiddenElements: true }),
    ).toBeTruthy();
    await fireEvent.press(
      screen.getByRole('button', { name: /Rep 1.*Hide Reflection/ }),
    );
    expect(props.onToggle).toHaveBeenCalledTimes(1);
    expect(props.onEdit).not.toHaveBeenCalled();
  },
);

it('notifies focus only after a completed reveal and fences cancelled or unmounted completions', async () => {
  const completions: Array<(result: { finished: boolean }) => void> = [];
  const stop = jest.fn();
  const parallel = jest.spyOn(Animated, 'parallel').mockReturnValue({
    start: (callback: (result: { finished: boolean }) => void) =>
      completions.push(callback),
    stop,
  } as unknown as ReturnType<typeof Animated.parallel>);
  const onOpened = jest.fn();
  const props = {
    open: true,
    contentKey: 'editor' as const,
    reduceMotion: false,
    onOpened,
  };
  try {
    const screen = await render(
      <SlidingEntryDetails {...props}>
        <TextInput />
      </SlidingEntryDetails>,
    );
    await fireEvent(screen.getByTestId('entry-details-content'), 'layout', {
      nativeEvent: { layout: { height: 144 } },
    });
    expect(onOpened).not.toHaveBeenCalled();
    await act(() => completions[0]!({ finished: false }));
    expect(onOpened).not.toHaveBeenCalled();
    await screen.rerender(
      <SlidingEntryDetails {...props} open={false}>
        <TextInput />
      </SlidingEntryDetails>,
    );
    const cancelledClose = completions.at(-1)!;
    expect(
      screen.getByTestId('entry-details-content', {
        includeHiddenElements: true,
      }),
    ).toBeTruthy();
    await act(() => completions[0]!({ finished: true }));
    expect(onOpened).not.toHaveBeenCalled();
    expect(stop).toHaveBeenCalled();
    await screen.rerender(
      <SlidingEntryDetails {...props}>
        <TextInput />
      </SlidingEntryDetails>,
    );
    await act(() => cancelledClose({ finished: true }));
    expect(screen.getByTestId('entry-details-content')).toBeTruthy();
    await act(() => completions.at(-1)!({ finished: true }));
    expect(onOpened).toHaveBeenCalledTimes(1);
    await screen.rerender(
      <SlidingEntryDetails {...props} open={false}>
        <TextInput />
      </SlidingEntryDetails>,
    );
    const finishClose = completions.at(-1)!;
    await act(() => finishClose({ finished: false }));
    expect(
      screen.getByTestId('entry-details-content', {
        includeHiddenElements: true,
      }),
    ).toBeTruthy();
    await act(() => finishClose({ finished: true }));
    expect(
      screen.queryByTestId('entry-details-content', {
        includeHiddenElements: true,
      }),
    ).toBeNull();
    await screen.rerender(
      <SlidingEntryDetails {...props}>
        <TextInput />
      </SlidingEntryDetails>,
    );
    await fireEvent(screen.getByTestId('entry-details-content'), 'layout', {
      nativeEvent: { layout: { height: 144 } },
    });
    await act(() => completions.at(-1)!({ finished: true }));
    expect(onOpened).toHaveBeenCalledTimes(2);
    const late = completions.at(-1)!;
    await screen.unmount();
    await act(() => late({ finished: true }));
    expect(onOpened).toHaveBeenCalledTimes(2);
  } finally {
    parallel.mockRestore();
  }
});

it('waits for a fresh editor measurement even when it matches the saved text height', async () => {
  const parallel = jest.spyOn(Animated, 'parallel').mockReturnValue({
    start: jest.fn(),
    stop: jest.fn(),
  } as unknown as ReturnType<typeof Animated.parallel>);
  try {
    const screen = await render(
      <SlidingEntryDetails open contentKey="saved" reduceMotion={false}>
        <TextInput />
      </SlidingEntryDetails>,
    );
    await fireEvent(screen.getByTestId('entry-details-content'), 'layout', {
      nativeEvent: { layout: { height: 144 } },
    });
    parallel.mockClear();
    await screen.rerender(
      <SlidingEntryDetails open contentKey="editor" reduceMotion={false}>
        <TextInput />
      </SlidingEntryDetails>,
    );
    expect(parallel).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId('entry-details-content'), 'layout', {
      nativeEvent: { layout: { height: 144 } },
    });
    expect(parallel).toHaveBeenCalledTimes(1);
    await screen.unmount();
  } finally {
    parallel.mockRestore();
  }
});

it.each([
  ['America/Toronto', '9:15 AM'],
  ['Europe/London', '2:15 PM'],
])(
  'shows the captured start in its display time zone (%s)',
  async (timeZone, time) => {
    const screen = await render(
      <ProgressEntryRow
        entry={{ ...savedEntry, timeZone: timeZone! }}
        index={0}
        expanded={false}
        onToggle={jest.fn()}
        reduceMotion
      />,
    );

    expect(screen.getByText(time!)).toBeTruthy();
    expect(
      screen.getByLabelText(
        `Rep 1. Say hello to someone. ${time}. Venue: Streets. No feeling yet`,
      ),
    ).toBeTruthy();
  },
);

it('uses the captured start time when displaying saved reflection controls', async () => {
  const onToggle = jest.fn();
  const screen = await render(
    <ProgressEntryRow
      entry={{
        ...savedEntry,
        startedAt: '2026-09-18T12:05:00.000Z',
        reflectionStatus: 'submitted' as const,
        reflectionText: 'A small step.',
      }}
      index={0}
      expanded={false}
      onToggle={onToggle}
      reduceMotion
    />,
  );

  expect(screen.getByText('8:05 AM')).toBeTruthy();
  expect(screen.queryByText('9:15 AM')).toBeNull();
  const row = screen.getByRole('button', {
    name: 'Rep 1. Say hello to someone. 8:05 AM. Venue: Streets. No feeling yet. View Reflection',
  });
  await fireEvent.press(row);
  expect(onToggle).toHaveBeenCalledTimes(1);
});

it('draws the navy rep ring, edit box and Cancel pill with board D2 and D2E colors', async () => {
  const screen = await render(
    <ProgressEntryRow
      entry={savedEntry}
      index={0}
      expanded={false}
      onToggle={jest.fn()}
      onEdit={jest.fn()}
      reduceMotion
      editing
    />,
  );
  const style = (node: { props: { style?: unknown } }) =>
    StyleSheet.flatten(node.props.style as never) ?? {};
  expect(style(screen.getByTestId('entry-ring')).borderColor).toBe(
    'rgba(252, 225, 203, 0.42)',
  );
  const box = screen.getByTestId('day-reflection-box');
  expect(style(box).borderColor).toBe('rgba(252, 225, 203, 0.1)');
  expect(style(box.children[0] as never)).toMatchObject({
    borderColor: 'rgba(252, 225, 203, 0.7)',
    borderWidth: 1.5,
  });
  // The ring draws outside the box like the board's spread shadow, and the box
  // takes the board's fill and label spacing.
  expect(style(box).margin).toBe(-4);
  expect(style(box.children[0] as never)).toMatchObject({
    backgroundColor: 'rgba(249, 239, 232, 0.08)',
    paddingTop: 11,
  });
  // Board D2E leaves 36 under the edited rep, outside the revealed editor.
  expect(
    style(screen.getByTestId('reflection-editor-measurement')).paddingBottom,
  ).toBeUndefined();
  expect(
    style(
      screen.getByTestId('entry-timeline', { includeHiddenElements: true })
        .parent!,
    ).paddingBottom,
  ).toBe(36);
  const cancel = screen.getByText('Cancel').parent!;
  expect(style(cancel)).toMatchObject({
    borderColor: 'rgba(249, 239, 232, 0.24)',
    backgroundColor: 'transparent',
  });
  // The pills split the row 1 : 1.4 with no side padding of their own.
  expect(style(cancel).paddingHorizontal).toBeUndefined();
  expect(style(screen.getByText('Cancel')).paddingHorizontal).toBe(12);
});

it('draws the navy chips, saved reflection, Edit pill and timeline with board D2 colors and sizes', async () => {
  const screen = await render(
    <>
      <ProgressEntryRow
        entry={{
          ...savedEntry,
          feeling: 'a_little_better',
          reflectionStatus: 'submitted' as const,
          reflectionText: 'A saved reflection.',
        }}
        index={0}
        expanded
        onToggle={jest.fn()}
        onEdit={jest.fn()}
        reduceMotion
      />
      <ProgressEntryRow
        entry={savedEntry}
        index={1}
        expanded={false}
        onToggle={jest.fn()}
        reduceMotion
        last
      />
    </>,
  );
  const style = (node: { props: { style?: unknown } }) =>
    StyleSheet.flatten(node.props.style as never) ?? {};
  const [chip, emptyChip] = screen.getAllByTestId('entry-feeling');
  // Board D2 fits the same face into a 17pt box on the 22pt chip disc.
  expect(
    within(chip!).getByTestId('feeling-features', {
      includeHiddenElements: true,
    }).props.transform,
  ).toBe(`translate(2.5 2.5) scale(${17 / 36})`);
  expect(style(chip!)).toMatchObject({
    backgroundColor: 'rgba(249, 239, 232, 0.08)',
    borderColor: 'rgba(249, 239, 232, 0.14)',
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 4,
  });
  // Board D2 sizes each pill 30 inside its border, so padding fills the
  // content to 30 and the border adds what it renders. A fixed outer height
  // drew 33 in Chrome, which floors the 1.5 dashed border to 1.
  expect(style(chip!).height).toBeUndefined();
  expect(style(emptyChip!)).toMatchObject({
    paddingVertical: 5,
    borderRadius: 999,
  });
  expect(style(emptyChip!).height).toBeUndefined();
  expect(style(within(emptyChip!).getByText('No feeling yet')).color).toBe(
    'rgba(249, 239, 232, 0.64)',
  );
  expect(
    screen
      .getByTestId('empty-feeling-circle', { includeHiddenElements: true })
      .queryAll((node) => node.props.strokeDasharray !== undefined)[0]!.props
      .stroke,
  ).toBe('rgba(249, 239, 232, 0.64)');
  expect(style(screen.getByTestId('reflection-content'))).toMatchObject({
    backgroundColor: 'rgba(249, 239, 232, 0.06)',
    borderColor: 'rgba(249, 239, 232, 0.12)',
    paddingTop: 11,
  });
  expect(
    style(screen.getByRole('button', { name: 'Edit reflection' })),
  ).toMatchObject({
    borderColor: 'rgba(249, 239, 232, 0.2)',
    borderRadius: 999,
    paddingVertical: 6.5,
    marginTop: 8,
  });
  expect(
    style(screen.getByRole('button', { name: 'Edit reflection' })).height,
  ).toBeUndefined();
  const [timeline] = screen.getAllByTestId('entry-timeline', {
    includeHiddenElements: true,
  });
  expect(style(timeline!).bottom).toBe(-6);
});

it('draws the cream Edit pill with board D2C colors and the feeling chip with a see-through veil like navy', async () => {
  const screen = await render(
    <AppearanceContext.Provider
      value={{
        ...themes.light,
        loading: false,
        saving: false,
        error: null,
        setAppearance: async () => {},
      }}
    >
      <ProgressEntryRow
        entry={{
          ...savedEntry,
          feeling: 'a_little_better',
          reflectionStatus: 'submitted' as const,
          reflectionText: 'A saved reflection.',
        }}
        index={0}
        expanded
        onToggle={jest.fn()}
        onEdit={jest.fn()}
        reduceMotion
      />
      <ProgressEntryRow
        entry={savedEntry}
        index={1}
        expanded={false}
        onToggle={jest.fn()}
        reduceMotion
        last
      />
    </AppearanceContext.Provider>,
  );
  const style = (node: { props: { style?: unknown } }) =>
    StyleSheet.flatten(node.props.style as never) ?? {};
  expect(
    style(screen.getByRole('button', { name: 'Edit reflection' })),
  ).toMatchObject({
    borderColor: '#E6D2C1',
    backgroundColor: '#FFFCF8',
    borderRadius: 999,
    paddingVertical: 6.5,
  });
  const [chip, emptyChip] = screen.getAllByTestId('entry-feeling');
  // D2C draws the recorded chip with a 1.5 border around its 30pt pill.
  // Anthony asked for navy's effect in place of the board's solid white: a
  // see-through light veil, so the cream sheet shows through the chip.
  expect(style(chip!)).toMatchObject({
    backgroundColor: 'rgba(255, 252, 248, 0.08)',
    borderColor: '#E6D2C1',
    borderWidth: 1.5,
    borderRadius: 999,
    paddingVertical: 4,
  });
  expect(style(chip!).height).toBeUndefined();
  expect(style(emptyChip!).borderColor).toBe('#E6D2C1');
  expect(style(within(emptyChip!).getByText('No feeling yet')).color).toBe(
    '#4A5E72',
  );
});

it.each([
  [
    'navy',
    themes.dark,
    {
      backgroundColor: 'rgba(252, 225, 203, 0.14)',
      borderColor: 'rgba(252, 225, 203, 0.34)',
    },
    '#FCE1CB',
  ],
  [
    'cream',
    themes.light,
    { backgroundColor: '#FCE1CB', borderColor: '#F2CBAE' },
    '#102C49',
  ],
])(
  'draws the %s venue badge before the feeling, as board D2VB1 does, and names the venue',
  async (_name, theme, fill, icon) => {
    const screen = await render(
      <AppearanceContext.Provider
        value={{
          ...theme,
          loading: false,
          saving: false,
          error: null,
          setAppearance: async () => {},
        }}
      >
        <ProgressEntryRow
          entry={{ ...savedEntry, venue: 'cafe' }}
          index={0}
          expanded={false}
          onToggle={jest.fn()}
          reduceMotion
        />
      </AppearanceContext.Provider>,
    );
    expect(
      screen.getByLabelText(
        'Rep 1. Say hello to someone. 9:15 AM. Venue: Cafe. No feeling yet',
      ),
    ).toBeTruthy();
    const row = screen.getByTestId('entry-metadata-row');
    const [badge, chip] = row.children as ReturnType<
      typeof screen.getByTestId
    >[];
    expect(badge!.props.testID).toBe('entry-venue');
    expect(chip!.props.testID).toBe('entry-feeling');
    expect(StyleSheet.flatten(badge!.props.style as never) ?? {}).toMatchObject(
      {
        ...fill,
        width: 30,
        height: 30,
        borderRadius: 15,
        borderWidth: 1.5,
        marginRight: -4,
      },
    );
    expect(within(badge!).queryByText(/Cafe/)).toBeNull();
    const [svg] = badge!.queryAll((node) => node.type === 'Svg');
    expect(svg!.props).toMatchObject({ width: 16, height: 16 });
    const [path] = badge!.queryAll((node) => node.type === 'Path');
    expect(path!.props).toMatchObject({
      d: 'M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Zm12 1h2a3 3 0 0 1 0 6h-2M2 22h18M7 2v4m4-4v4m4-4v4',
      stroke: icon,
      strokeWidth: 1.8,
    });
  },
);

it('hides the venue badge on the rep being edited and keeps its feeling chip, as boards D2E and D2EC do', async () => {
  const screen = await render(
    <ProgressEntryRow
      entry={{ ...savedEntry, venue: 'bars' }}
      index={0}
      expanded={false}
      onToggle={jest.fn()}
      onEdit={jest.fn()}
      reduceMotion
      editor={<TextInput />}
    />,
  );
  expect(
    screen.getByRole('button', {
      name: 'Rep 1. Say hello to someone. 9:15 AM. Venue: Bars & Clubs. No feeling yet. Cancel',
    }),
  ).toBeTruthy();
  const meta = within(screen.getByTestId('entry-metadata-row'));
  expect(
    meta.queryByTestId('entry-venue', { includeHiddenElements: true }),
  ).toBeNull();
  expect(
    meta.getByText('No feeling yet', { includeHiddenElements: true }),
  ).toBeTruthy();
});
