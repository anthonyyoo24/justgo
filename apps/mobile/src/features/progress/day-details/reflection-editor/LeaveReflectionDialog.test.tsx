import { fireEvent, render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { AppearanceContext } from '../../../../platform/appearance/appearance';
import { themes, type Appearance } from '../../../../theme/palettes';
import { stopPaint } from '../../../../theme/stop-paint';
import { LeaveReflectionDialog } from './LeaveReflectionDialog';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../../test-support/svg'),
);

const inTheme = (appearance: Appearance, ui: ReactElement) => (
  <AppearanceContext.Provider
    value={{
      ...themes[appearance],
      loading: false,
      saving: false,
      error: null,
      setAppearance: async () => {},
    }}
  >
    {ui}
  </AppearanceContext.Provider>
);

const actions = {
  onSave: jest.fn(),
  onKeepEditing: jest.fn(),
  onDiscard: jest.fn(),
};
const dialog = (overrides: Partial<{ submitting: boolean }> = {}) => (
  <LeaveReflectionDialog
    open
    submitting={false}
    savingVisible={false}
    saveDisabled={false}
    {...actions}
    {...overrides}
  />
);
const flat = (style: unknown): Record<string, unknown> => ({
  ...StyleSheet.flatten(style as Parameters<typeof StyleSheet.flatten>[0]),
});
const buttonStyle = (
  screen: Awaited<ReturnType<typeof render>>,
  name: string,
) => flat(screen.getByRole('button', { name }).props.style);

beforeEach(() => jest.clearAllMocks());

// Boards LR1 (cream) and LR1N (navy): the card matches the Day sheet under it,
// and Save is a flat primary pill with no lip.
it.each([
  {
    appearance: 'dark',
    fill: ['#183856', '#11293F'],
    edge: 'rgba(249, 239, 232, 0.14)',
    title: '#F9EFE8',
    save: '#FCE1CB',
    outline: 'rgba(249, 239, 232, 0.2)',
    danger: '#F4A399',
  },
  {
    appearance: 'light',
    fill: ['#F9EFE8', '#F9EFE8'],
    edge: '#E6D2C1',
    title: '#102C49',
    save: '#142F46',
    // A little darker than the editor's Cancel outline, so it shows on cream.
    outline: '#D2B8A2',
    danger: '#B3261E',
  },
] as const)(
  'draws the $appearance card in the Day sheet material',
  async ({ appearance, ...expected }) => {
    const screen = await render(inTheme(appearance, dialog()));
    const card = flat(
      screen.getByTestId('leave-reflection-dialog').props.style,
    );
    expect(card).toMatchObject({
      borderRadius: 26,
      borderColor: expected.edge,
    });
    const material = screen.getByTestId('leave-reflection-material', {
      includeHiddenElements: true,
    });
    expect(flat(material.props.style)).toMatchObject({
      borderRadius: 26,
      overflow: 'hidden',
    });
    const stops = material
      .queryAll((node) => node.type === 'Stop')
      .slice(0, 2)
      .map((node) => ({
        stopColor: node.props.stopColor as unknown,
        stopOpacity: node.props.stopOpacity as unknown,
      }));
    expect(stops).toEqual(expected.fill.map((color) => stopPaint(color)));
    expect(flat(screen.getByRole('header').props.style).color).toBe(
      expected.title,
    );
    const save = buttonStyle(screen, 'Save Reflection');
    expect(save.backgroundColor).toBe(expected.save);
    expect(save.boxShadow).toBeUndefined();
    expect(buttonStyle(screen, 'Keep editing')).toMatchObject({
      borderWidth: 1.5,
      borderColor: expected.outline,
    });
    expect(flat(screen.getByText('Discard changes').props.style).color).toBe(
      expected.danger,
    );
  },
);

it('names the dialog and stacks Save, Keep editing and Discard', async () => {
  const screen = await render(inTheme('dark', dialog()));
  expect(screen.getByLabelText('Leave your reflection?')).toHaveProp(
    'role',
    'alertdialog',
  );
  expect(
    screen.getByText('Your changes to this reflection aren’t saved yet.'),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Save Reflection' }),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Keep editing' }));
  await fireEvent.press(
    screen.getByRole('button', { name: 'Discard changes' }),
  );
  expect(actions.onSave).toHaveBeenCalledTimes(1);
  expect(actions.onKeepEditing).toHaveBeenCalledTimes(1);
  expect(actions.onDiscard).toHaveBeenCalledTimes(1);
});

it('holds Discard and escape while a save runs', async () => {
  const screen = await render(inTheme('light', dialog({ submitting: true })));
  expect(
    screen.getByRole('button', { name: 'Discard changes' }),
  ).toBeDisabled();
  await fireEvent(
    screen.getByLabelText('Leave your reflection?'),
    'accessibilityEscape',
  );
  expect(actions.onKeepEditing).not.toHaveBeenCalled();
});
