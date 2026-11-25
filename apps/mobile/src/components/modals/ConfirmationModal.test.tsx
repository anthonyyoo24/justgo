import { act, fireEvent, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { ConfirmationModal } from './ConfirmationModal';
import { themes } from '../../theme/palettes';
import { AppearanceContext } from '../../platform/appearance/appearance';
import { useModalIsolation } from '../../platform/modals/useModalIsolation';

const originalWindow = Dimensions.get('window');
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('../../platform/modals/useModalIsolation', () => ({
  useModalIsolation: jest.fn(),
}));
const cancel = jest.fn();
const confirm = jest.fn();
const props = {
  title: 'Delete saved data?',
  message: 'Your account and downloaded files remain.',
  confirmLabel: 'Delete',
  progressLabel: 'Deleting saved data',
  busy: false,
  disabled: false,
  error: null,
  destructive: true,
  onCancel: cancel,
  onConfirm: confirm,
};
beforeEach(() => {
  jest.clearAllMocks();
});
afterEach(
  async () => await act(() => Dimensions.set({ window: originalWindow })),
);
// Navy is the default; these cases pin the cream colors, and the last pins navy.
function InCream({ children }: { children: ReactNode }) {
  return (
    <AppearanceContext.Provider
      value={{
        ...themes.light,
        loading: false,
        saving: false,
        error: null,
        setAppearance: async () => {},
      }}
    >
      {children}
    </AppearanceContext.Provider>
  );
}
it('retains modal isolation, device safe areas and accessible destructive actions', async () => {
  const screen = await render(<ConfirmationModal {...props} />, {
    wrapper: InCream,
  });
  expect(useModalIsolation).toHaveBeenCalledWith(
    expect.objectContaining({ current: expect.anything() }),
  );
  const modal = screen.container.queryAll(
    (node) => typeof node.props.onRequestClose === 'function',
  )[0]!;
  expect(modal.props).toMatchObject({
    transparent: true,
    visible: true,
    presentationStyle: 'overFullScreen',
  });
  expect(screen.getByLabelText(props.title).parent!.props.style).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ paddingTop: 47, paddingBottom: 34 }),
    ]),
  );
  expect(screen.getByLabelText(props.title)).toHaveProp(
    'accessibilityViewIsModal',
    true,
  );
  expect(screen.getByRole('button', { name: props.confirmLabel })).toHaveStyle({
    backgroundColor: '#B3261E',
  });
  expect(screen.getByText(props.confirmLabel)).toHaveStyle({
    color: '#FFFCF8',
  });
  await fireEvent.press(
    screen.getByRole('button', { name: props.confirmLabel }),
  );
  expect(confirm).toHaveBeenCalledTimes(1);
  await fireEvent(screen.getByLabelText(props.title), 'accessibilityEscape');
  expect(cancel).toHaveBeenCalledTimes(1);
});
it('stacks the actions at larger font sizes and guards native dismissal while busy', async () => {
  await act(() =>
    Dimensions.set({ window: { ...originalWindow, fontScale: 2 } }),
  );
  const screen = await render(<ConfirmationModal {...props} busy />);
  expect(screen.getByRole('button', { name: 'Cancel' })).toHaveStyle({
    width: '100%',
  });
  expect(screen.getByRole('button', { name: props.confirmLabel })).toHaveStyle({
    width: '100%',
  });
  expect(
    screen.getByRole('progressbar', { name: props.progressLabel }),
  ).toBeTruthy();
  await act(() =>
    screen.container
      .queryAll((node) => typeof node.props.onRequestClose === 'function')[0]!
      .props.onRequestClose(),
  );
  await fireEvent(screen.getByLabelText(props.title), 'accessibilityEscape');
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  await fireEvent.press(
    screen.getByRole('button', { name: props.confirmLabel }),
  );
  expect(cancel).not.toHaveBeenCalled();
  expect(confirm).not.toHaveBeenCalled();
});

it('cancels on a tap outside the dialog, and not while busy', async () => {
  const screen = await render(<ConfirmationModal {...props} />);
  const scrim = () =>
    screen.getByTestId('confirmation-scrim', { includeHiddenElements: true });
  // It fills the scrim behind the card and stays out of VoiceOver. It takes
  // the touch as a plain View, so web renders it with no tabindex and the
  // modal's first focus stays on Cancel (the account-deletion journey).
  expect(scrim()).toHaveStyle({ position: 'absolute', top: 0, bottom: 0 });
  expect(scrim().props).toMatchObject({
    accessible: false,
    importantForAccessibility: 'no-hide-descendants',
  });
  expect(scrim().props.onPress).toBeUndefined();
  await fireEvent(scrim(), 'responderRelease');
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(confirm).not.toHaveBeenCalled();
  await screen.rerender(<ConfirmationModal {...props} busy />);
  await fireEvent(scrim(), 'responderRelease');
  expect(cancel).toHaveBeenCalledTimes(1);
});

it('uses the normal action color for logout, including its loading indicator', async () => {
  const screen = await render(
    <ConfirmationModal {...props} destructive={false} confirmLabel="Log out" />,
    { wrapper: InCream },
  );
  const cream = themes.light.colors;
  expect(screen.getByRole('button', { name: 'Log out' })).toHaveStyle({
    backgroundColor: cream.primary,
  });
  expect(screen.getByText('Log out')).toHaveStyle({ color: cream.onPrimary });
  await screen.rerender(
    <ConfirmationModal
      {...props}
      destructive={false}
      confirmLabel="Log out"
      progressLabel="Logging out"
      busy
    />,
  );
  expect(screen.getByRole('progressbar', { name: 'Logging out' })).toHaveProp(
    'color',
    cream.onPrimary,
  );
});

it.each([
  ['dark', 'rgba(2, 10, 18, 0.62)'],
  ['light', 'rgba(16, 44, 73, 0.42)'],
] as const)(
  'draws the %s delete dialog as boards U1D and U1DC do',
  async (appearance, scrim) => {
    const theme = themes[appearance];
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
        <ConfirmationModal {...props} />
      </AppearanceContext.Provider>,
    );
    const dialog = screen.getByLabelText(props.title);
    // Both boards draw the same warm card on a scrim tinted by the theme.
    expect(dialog).toHaveStyle({
      backgroundColor: '#FFFCF8',
      boxShadow: '0px 24px 60px rgba(2, 10, 18, 0.35)',
    });
    expect(dialog.parent!.props.style).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ backgroundColor: scrim }),
      ]),
    );
    expect(screen.getByText(props.title)).toHaveStyle({ color: '#102C49' });
    expect(screen.getByText(props.message)).toHaveStyle({ color: '#4A5E72' });
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveStyle({
      borderColor: '#D8C6B6',
    });
    expect(
      screen.getByRole('button', { name: props.confirmLabel }),
    ).toHaveStyle({ backgroundColor: '#B3261E' });
    expect(screen.getByText(props.confirmLabel)).toHaveStyle({
      color: '#FFFCF8',
    });
    // The card pads 24, 22 and 20 and spaces its parts by 10, actions 20 below.
    expect(dialog).toHaveStyle({ paddingBottom: 20 });
    expect(
      StyleSheet.flatten(
        screen.getByRole('button', { name: 'Cancel' }).parent!.props.style,
      ),
    ).toMatchObject({ gap: 10, paddingTop: 20, paddingHorizontal: 22 });
    expect(
      StyleSheet.flatten(dialog.parent!.props.style).paddingHorizontal,
    ).toBe(22);
  },
);

it('draws a white card with Cancel before a red Delete, left-aligned, in navy', async () => {
  const navy = themes.dark.colors;
  const screen = await render(
    <AppearanceContext.Provider
      value={{
        ...themes.dark,
        loading: false,
        saving: false,
        error: null,
        setAppearance: async () => {},
      }}
    >
      <ConfirmationModal {...props} />
    </AppearanceContext.Provider>,
  );
  const dialog = screen.getByLabelText(props.title);
  expect(dialog).toHaveStyle({ backgroundColor: navy.dialog });
  expect(dialog.parent!.props.style).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ backgroundColor: navy.scrim }),
    ]),
  );
  expect(screen.getByText(props.title)).toHaveStyle({ color: navy.cardText });
  expect(screen.getByText(props.title)).not.toHaveStyle({
    textAlign: 'center',
  });
  expect(screen.getByText(props.message)).toHaveStyle({
    color: navy.cardMutedText,
  });
  expect(
    screen
      .getAllByRole('button')
      .map((button) => button.props.accessibilityLabel),
  ).toEqual(['Cancel', props.confirmLabel]);
  expect(screen.getByRole('button', { name: props.confirmLabel })).toHaveStyle({
    backgroundColor: navy.danger,
  });
  expect(screen.getByText(props.confirmLabel)).toHaveStyle({
    color: navy.dialog,
  });
});
