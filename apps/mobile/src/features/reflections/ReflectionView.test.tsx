import { fireEvent, render, within } from '@testing-library/react-native';
import * as ReactNative from 'react-native';
import { Dimensions, StyleSheet } from 'react-native';
import type { ReactElement } from 'react';
import { AppearanceContext } from '../../platform/appearance/appearance';
import { themes, type Appearance } from '../../theme/palettes';
import { ReflectionView } from './ReflectionView';

jest.mock('expo-router', () => ({ Link: () => null }));
jest.mock('react-native-svg', () =>
  jest.requireActual('../../../test-support/svg'),
);

const props = () => ({
  feeling: null,
  text: '',
  onFeelingChange: jest.fn(),
  onTextChange: jest.fn(),
  onSubmit: jest.fn(),
});

afterEach(() => jest.restoreAllMocks());

const inTheme = (appearance: Appearance, view: ReactElement) => (
  <AppearanceContext.Provider
    value={{
      ...themes[appearance],
      loading: false,
      saving: false,
      error: null,
      setAppearance: async () => {},
    }}
  >
    {view}
  </AppearanceContext.Provider>
);

it.each(['light', 'dark'] as const)(
  'rings only the chosen face in the %s accent and fades the others',
  async (appearance) => {
    const { colors } = themes[appearance];
    const base = props();
    const screen = await render(
      inTheme(appearance, <ReflectionView {...base} />),
    );
    expect(screen.queryByTestId('feeling-ring')).toBeNull();
    for (const radio of screen.getAllByRole('radio')) {
      expect(
        StyleSheet.flatten(
          within(radio).getByTestId(/^feeling-face-/).props.style,
        )?.opacity ?? 1,
      ).toBe(1);
    }
    await screen.rerender(
      inTheme(
        appearance,
        <ReflectionView {...base} feeling="a_little_better" />,
      ),
    );
    const chosen = screen.getByRole('radio', { name: 'A little bit better' });
    expect(screen.getAllByTestId('feeling-ring')).toHaveLength(1);
    expect(within(chosen).getByTestId('feeling-ring')).toHaveStyle({
      boxShadow: `0px 0px 18px 4px ${colors.selectionGlow}`,
    });
    const [ring] = within(chosen)
      .getByTestId('feeling-ring')
      .queryAll((node) => node.type === 'Circle', {
        includeHiddenElements: true,
      } as never);
    // Board R1 and R3 ring the 52pt face 3pt out with a 2.5pt line.
    expect(ring!.props).toMatchObject({
      stroke: colors.primary,
      strokeWidth: 2.5,
      r: (52 + 2 * 5.5 - 2.5) / 2,
    });
    expect(within(chosen).getByText('A little bit better')).toHaveStyle({
      color: colors.choiceLabelSelected,
    });
    expect(screen.getByText('A lot better')).toHaveStyle({
      color: colors.choiceLabel,
    });
    for (const radio of screen.getAllByRole('radio')) {
      const face = within(radio).getByTestId(/^feeling-face-/);
      expect(StyleSheet.flatten(face.props.style)?.opacity ?? 1).toBe(
        radio === chosen ? 1 : 0.55,
      );
    }
  },
);

it('draws each face with board R1 eyes, mouth and stroke in a 36pt box on the 52pt disc', async () => {
  const screen = await render(
    inTheme('dark', <ReflectionView {...props()} feeling="a_lot_better" />),
  );
  for (const radio of screen.getAllByRole('radio')) {
    const features = within(radio).getByTestId('feeling-features', {
      includeHiddenElements: true,
    });
    expect(features.props.transform).toBe('translate(8 8) scale(1)');
    const [left, right] = features.queryAll((node) => node.type === 'Circle', {
      includeHiddenElements: true,
    } as never);
    expect(left!.props).toMatchObject({ cx: '12.6', cy: '15.1', r: '2' });
    expect(right!.props).toMatchObject({ cx: '23.4', cy: '15.1', r: '2' });
    const [mouth] = features.queryAll((node) => node.type === 'Path', {
      includeHiddenElements: true,
    } as never);
    expect(mouth!.props.strokeWidth).toBe('2.2');
    expect(mouth!.props.d).toMatch(/^M10\.8 [\d.]+ Q18 [\d.]+ 25\.2 [\d.]+$/);
  }
});

it.each(['light', 'dark'] as const)(
  'draws the ground, writing box and button from the %s theme',
  async (appearance) => {
    const theme = themes[appearance];
    const screen = await render(
      inTheme(appearance, <ReflectionView {...props()} text="A small win" />),
    );
    const input = screen.getByLabelText('Your reflection');
    expect(input).toHaveStyle({
      backgroundColor: theme.colors.field,
      borderColor: theme.colors.fieldBorder,
      color: theme.colors.text,
    });
    expect(input.props.placeholderTextColor).toBe(
      theme.colors.fieldPlaceholder,
    );
    // The caret and selection take the theme accent, as in the Day sheet
    // editor, not the iOS system blue.
    expect(input.props.selectionColor).toBe(theme.colors.sectionLabel);
    // Board R3 lifts the cream box on a soft shadow; R1 draws navy flat.
    expect(StyleSheet.flatten(input.props.style).boxShadow).toBe(
      theme.colors.fieldShadow ?? undefined,
    );
    for (const supporting of ['Compared to before the opener.', 'Choose one.'])
      expect(screen.getByText(supporting)).toHaveStyle({
        color: theme.colors.supportingText,
      });
    expect(input.props.keyboardAppearance).toBe(theme.keyboard);
    expect(screen.getByText('How do you feel?')).toHaveStyle({
      color: theme.colors.text,
    });
    expect(screen.getByRole('button', { name: 'Save Reflection' })).toHaveStyle(
      {
        backgroundColor: theme.colors.primary,
      },
    );
    expect(screen.getByText('Save Reflection')).toHaveStyle({
      color: theme.colors.onPrimary,
    });
  },
);

it('labels the middle feeling The same and still saves its stored code', async () => {
  const base = props();
  const screen = await render(<ReflectionView {...base} />);
  const same = screen.getByRole('radio', { name: 'The same' });
  expect(within(same).getByText('The same')).toBeTruthy();
  expect(screen.queryByText(/pretty much/i)).toBeNull();
  await fireEvent.press(same);
  expect(base.onFeelingChange).toHaveBeenCalledWith('about_the_same');
});

it('starts unselected and offers Skip until a feeling or written text is present', async () => {
  const base = props();
  const screen = await render(<ReflectionView {...base} />);
  expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy();
  expect(screen.getAllByRole('radio')).toHaveLength(5);
  expect(
    screen
      .getAllByRole('radio')
      .every((radio) => !radio.props.accessibilityState.checked),
  ).toBe(true);
  await fireEvent.press(
    screen.getByRole('radio', { name: 'A little bit better' }),
  );
  expect(base.onFeelingChange).toHaveBeenCalledWith('a_little_better');
  await screen.rerender(<ReflectionView {...base} feeling="a_little_better" />);
  expect(screen.getByRole('button', { name: 'Save Reflection' })).toBeTruthy();
  expect(
    screen.getByRole('radio', { name: 'A little bit better' }).props
      .accessibilityState.checked,
  ).toBe(true);
  await fireEvent.press(
    screen.getByRole('radio', { name: 'A little bit better' }),
  );
  expect(base.onFeelingChange).toHaveBeenLastCalledWith(null);
  await screen.rerender(<ReflectionView {...base} feeling={null} />);
  expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy();
  expect(screen.getByText('Choose one.')).toBeTruthy();
  await screen.rerender(<ReflectionView {...base} text="A small win" />);
  expect(screen.getByRole('button', { name: 'Save Reflection' })).toBeTruthy();
  await screen.rerender(<ReflectionView {...base} text="   " />);
  expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy();
});

it('has native multiline entry and only the bottom exit, including with unsaved input', async () => {
  const base = props();
  const screen = await render(<ReflectionView {...base} />);
  const input = screen.getByLabelText('Your reflection');
  expect(input.props.multiline).toBe(true);
  const { width } = Dimensions.get('window');
  expect(StyleSheet.flatten(input.props.style).minHeight).toBe(
    (170 * Math.min(width, 390)) / 390,
  );
  await fireEvent.changeText(input, 'I tried even though I was nervous.');
  expect(base.onTextChange).toHaveBeenCalledWith(
    'I tried even though I was nervous.',
  );
  expect(screen.queryByText('Dictate')).toBeNull();
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy();
  await screen.rerender(<ReflectionView {...base} text="A note" />);
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Save Reflection' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Close reflection' })).toBeNull();
  expect(screen.queryByText('Leave your reflection?')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Discard and skip' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Keep editing' })).toBeNull();
});

it.each([1, 2])(
  'keeps the bottom exit outside the focused scroll area on a small phone at text scale %s',
  async (fontScale) => {
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({
      width: 375,
      height: 667,
      scale: 2,
      fontScale,
    });
    const base = props();
    const screen = await render(<ReflectionView {...base} />);
    const viewport = screen.getByTestId('reflection-scroll');
    const input = screen.getByLabelText('Your reflection');
    const measure = async (node: typeof input, y: number, height: number) =>
      await fireEvent(node, 'layout', {
        nativeEvent: { layout: { x: 0, y, width: 375, height } },
      });
    const inputTop = fontScale === 1 ? 92 : 130;
    await measure(viewport, 0, 550);
    await measure(
      screen.getByTestId('reflection-section'),
      350,
      inputTop + 170,
    );
    await measure(input, inputTop, 170);
    await fireEvent(input, 'focus');
    await measure(viewport, 0, 260);
    expect(StyleSheet.flatten(input.props.style).height).toBe(
      260 - inputTop - 12 - 16,
    );
    expect(input.props.scrollEnabled).toBe(true);
    expect(within(viewport).queryByRole('button', { name: 'Skip' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
    expect(base.onSubmit).toHaveBeenCalledTimes(1);
    await screen.rerender(
      <ReflectionView {...base} text="Disposable reflection" />,
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Save Reflection' }),
    );
    expect(base.onSubmit).toHaveBeenCalledTimes(2);
  },
);

it('keeps the page title for screen readers only and asks about the opener or the approach', async () => {
  const screen = await render(<ReflectionView {...props()} />);
  // Boards R1NT and R3NT clip the title to a hidden 1pt box.
  expect(screen.getByRole('header', { name: 'Reflection' })).toHaveStyle({
    position: 'absolute',
    width: 1,
    height: 1,
    overflow: 'hidden',
    color: 'transparent',
  });
  expect(screen.getByText('Compared to before the opener.')).toBeTruthy();
  expect(screen.queryByText(/challenge/i)).toBeNull();
  await screen.rerender(<ReflectionView {...props()} kind="approach" />);
  expect(screen.getByText('Compared to before the approach.')).toBeTruthy();
  expect(screen.queryByText('Compared to before the opener.')).toBeNull();
});

it('disables duplicate saves immediately, shows delayed saving feedback and keeps text editable', async () => {
  const base = props();
  const screen = await render(<ReflectionView {...base} text="First" busy />);
  expect(
    screen.getByRole('button', { name: 'Save Reflection' }),
  ).toBeDisabled();
  expect(screen.queryByText('Saving…')).toBeNull();
  expect(screen.queryByTestId('reflection-submit-spinner')).toBeNull();
  expect(screen.getByLabelText('Your reflection').props.editable).toBe(true);
  await screen.rerender(
    <ReflectionView {...base} text="First" busy savingVisible />,
  );
  expect(
    screen.getByRole('button', { name: 'Saving reflection' }).props
      .accessibilityState,
  ).toMatchObject({ disabled: true, busy: true });
  expect(screen.getByTestId('reflection-submit-spinner')).toBeTruthy();
  expect(screen.queryByText('Save Reflection')).toBeNull();
  expect(screen.queryByText('Saving…')).toBeNull();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Saving reflection' }),
  );
  expect(base.onSubmit).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Your reflection'), 'Newer');
  expect(base.onTextChange).toHaveBeenCalledWith('Newer');
  await screen.rerender(<ReflectionView {...base} text="Newer" />);
  expect(screen.getByRole('button', { name: 'Save Reflection' })).toBeEnabled();
  expect(screen.getByText('Save Reflection')).toBeTruthy();
  expect(screen.queryByTestId('reflection-submit-spinner')).toBeNull();
});
it('lets a saved feeling change and keeps validation inline', async () => {
  const base = props();
  const screen = await render(
    <ReflectionView
      {...base}
      text="Saved"
      feeling="a_lot_better"
      error="Check this field"
    />,
  );
  expect(
    screen
      .getAllByRole('radio')
      .some((r) => r.props.accessibilityState.disabled),
  ).toBe(false);
  await fireEvent.press(screen.getByRole('radio', { name: 'The same' }));
  expect(base.onFeelingChange).toHaveBeenCalledWith('about_the_same');
  expect(screen.getByText('Check this field')).toBeTruthy();
});

it('spaces the screen as boards R1NT and R3NT do at 390pt', async () => {
  // The test window is wider than 390pt, so the board sizes apply unscaled.
  const { width, fontScale } = Dimensions.get('window');
  expect(width).toBeGreaterThanOrEqual(390);
  const screen = await render(<ReflectionView {...props()} />);
  // With no visible title, the question starts 46 below the status bar.
  expect(screen.getByText('How do you feel?')).toHaveStyle({ marginTop: 46 });
  expect(screen.getByTestId('feeling-choices')).toHaveStyle({
    marginTop: 41,
    marginHorizontal: -10,
  });
  for (const radio of screen.getAllByRole('radio'))
    expect(radio).toHaveStyle({ width: 64 });
  expect(screen.getByText('A lot worse')).toHaveStyle({
    fontSize: 10.5 * Math.max(1, fontScale),
  });
  expect(screen.getByTestId('reflection-section')).toHaveStyle({
    marginTop: 48,
  });
  expect(
    screen.getByTestId('reflection-scroll').props.contentContainerStyle,
  ).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ paddingHorizontal: 24 }),
    ]),
  );
  expect(
    StyleSheet.flatten(screen.getByLabelText('Your reflection').props.style)
      .height,
  ).toBe(170);
});

it.each([
  ['light', '0px 2px 6px rgba(110, 70, 40, 0.1)'],
  ['dark', undefined],
] as const)(
  'draws the %s reflection heading and face lift the way boards R3 and R1 do',
  async (appearance, lift) => {
    const screen = await render(
      inTheme(
        appearance,
        <ReflectionView {...props()} feeling="a_little_better" />,
      ),
    );
    // The Skip button already makes the feeling and the text optional, so
    // the boards draw no Optional tag and no hint line: the placeholder
    // alone asks the questions.
    expect(screen.getByRole('header', { name: 'Your reflection' })).toHaveStyle(
      { fontSize: 23, lineHeight: 28 },
    );
    expect(screen.queryByText(/optional/i)).toBeNull();
    expect(screen.queryByText(/What went well/)).toBeNull();
    expect(screen.getByLabelText('Your reflection').props.placeholder).toBe(
      'What happened? What did you do well, and what would you do differently next time?',
    );
    for (const radio of screen.getAllByRole('radio')) {
      const chosen = radio.props.accessibilityState?.checked === true;
      expect(
        StyleSheet.flatten(
          within(radio).getByTestId('feeling-disc').props.style,
        ).boxShadow,
      ).toBe(chosen ? undefined : lift);
    }
  },
);
