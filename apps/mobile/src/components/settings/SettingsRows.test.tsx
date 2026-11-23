jest.mock('react-native-svg', () =>
  jest.requireActual('../../../test-support/svg'),
);
import type React from 'react';
import { act, render } from '@testing-library/react-native';
import { Text, StyleSheet, Dimensions } from 'react-native';
import { SettingsGroup, SettingsRowContent } from './SettingsRows';
import { colors } from '../../theme/tokens';
import { themes } from '../../theme/palettes';
import { AppearanceContext } from '../../platform/appearance/appearance';

const originalWindow = Dimensions.get('window');
async function changeWindow(width: number, fontScale: number) {
  await act(() =>
    Dimensions.set({ window: { ...originalWindow, width, fontScale } }),
  );
}
beforeEach(async () => await changeWindow(390, 1));
afterEach(
  async () => await act(() => Dimensions.set({ window: originalWindow })),
);

it('keeps an absent numeric accessory from becoming raw text in a native row', async () => {
  const screen = await render(
    <SettingsRowContent icon="account" label="Preference" accessory={0} />,
  );
  expect(screen.getByText('Preference')).toBeTruthy();
  expect(screen.toJSON()).toEqual(
    expect.objectContaining({
      children: expect.not.arrayContaining(['0']),
    }),
  );
});

it('renders a supplied accessory without changing the row label', async () => {
  const screen = await render(
    <SettingsRowContent
      icon="account"
      label="Preference"
      accessory={<Text>Accessory ready</Text>}
    />,
  );
  expect(screen.getByText('Preference')).toBeTruthy();
  expect(screen.getByText('Accessory ready')).toBeTruthy();
});

it.each([
  { destructive: true, color: '#B3261E' },
  { destructive: false, color: colors.ink },
])(
  'uses matching icon and label colors for destructive=$destructive',
  async ({ destructive, color }) => {
    const screen = await render(
      <SettingsRowContent
        icon="delete"
        label="Delete data"
        destructive={destructive}
      />,
    );
    expect(screen.getByText('Delete data')).toHaveStyle({ color });
    expect(
      screen.container.queryAll((node) => node.type === 'Path')[0]!.props
        .stroke,
    ).toBe(color);
  },
);

const navy = themes.dark.colors;
const cream = themes.light.colors;
function themed(appearance: 'dark' | 'light', children: React.ReactNode) {
  return (
    <AppearanceContext.Provider
      value={{
        ...themes[appearance],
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

it.each([1, 1.3, 1.6])(
  'shows a subtitle in the row’s flow under its label at font scale %s (S1, U1)',
  async (fontScale) => {
    await changeWindow(320, fontScale);
    const screen = await render(
      <SettingsRowContent
        icon="google"
        label="Google"
        subtitle="Sign in with Google."
      />,
    );
    const label = screen.getByText('Google');
    const subtitle = screen.getByText('Sign in with Google.');
    expect(label).toHaveStyle({ fontSize: 15 * fontScale, fontWeight: '600' });
    expect(subtitle).toHaveStyle({
      fontSize: 12.5 * fontScale,
      fontWeight: '500',
    });
    expect(subtitle.props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(subtitle.props.style).position).toBeUndefined();
    expect(label.parent).toBe(subtitle.parent);
    // The board draws the Google mark 15 x 15 inside its chip.
    const logo = screen.container.queryAll((node) => node.type === 'Svg')[0]!;
    expect(logo.props.width).toBe(15);
    expect(logo.props.height).toBe(15);
  },
);

it.each([
  ['dark', navy, '#F9EFE8', '#DDBFA6', '#E0D2C5', '#FCE1CB'],
  ['light', cream, '#FFFCF8', '#E6D2C1', '#EADCCF', '#C8603F'],
] as const)(
  'draws the %s group as boards S1 and S1C do: a small uppercase label, a raised card, chips and full-width dividers',
  async (appearance, roles, card, border, divider, label) => {
    const screen = await render(
      themed(
        appearance,
        <SettingsGroup title="Account & data">
          <SettingsRowContent icon="account" label="Account" chevron />
          <SettingsRowContent icon="delete" label="Delete data" destructive />
        </SettingsGroup>,
      ),
    );
    expect(screen.getByRole('header', { name: 'Account & data' })).toHaveStyle({
      color: label,
      fontSize: 10.5,
      letterSpacing: 1.7,
      textTransform: 'uppercase',
    });
    expect(screen.getByTestId('settings-group-card')).toHaveStyle({
      backgroundColor: card,
      borderColor: border,
      borderWidth: 1.5,
      borderRadius: 22,
      boxShadow: roles.settings.cardShadow,
    });
    const rule = screen.getByTestId('settings-row-divider');
    expect(rule).toHaveStyle({ backgroundColor: divider, height: 1 });
    expect(StyleSheet.flatten(rule.props.style).marginLeft).toBeUndefined();
    const [chip, dangerChip] = screen.getAllByTestId('settings-row-chip');
    expect(chip).toHaveStyle({
      width: 34,
      height: 34,
      backgroundColor: '#FCE1CB',
    });
    expect(dangerChip).toHaveStyle({ backgroundColor: '#F6DAD3' });
    expect(screen.getByText('Account')).toHaveStyle({ color: '#102C49' });
    expect(screen.getByText('Delete data')).toHaveStyle({ color: '#B3261E' });
    // Row icons are 18pt at a 1.8 stroke and the chevron 16pt at 2.2, #9A8676.
    const svgs = screen.container.queryAll((node) => node.type === 'Svg');
    expect(svgs.map((svg) => svg.props.width)).toEqual([18, 16, 18]);
    const chevron = svgs[1]!.queryAll((node) => node.type === 'Path')[0]!;
    expect(chevron.props).toMatchObject({
      d: 'M9 5l7 7-7 7',
      stroke: '#9A8676',
      strokeWidth: 2.2,
    });
  },
);

it.each([
  [{}, 8],
  [{ subtitle: 'Touch feedback.' }, 10],
  [{ accessory: <Text>On</Text> }, 8],
] as const)(
  'pads a row %o by its board: 10pt with a subtitle, 8pt otherwise',
  async (extra, padding) => {
    const screen = await render(
      <SettingsRowContent icon="haptics" label="Haptics" {...extra} />,
    );
    expect(screen.getByText('Haptics').parent!.parent).toHaveStyle({
      paddingVertical: padding,
      paddingHorizontal: 14,
      gap: 12,
    });
  },
);

it('lets a group set its rows’ padding, as Account and Data do (U1, V1), and shows its note', async () => {
  const screen = await render(
    themed(
      'dark',
      <SettingsGroup
        title="Login methods"
        rowPadding={11}
        footnote="Turn off Apple to log out on this phone."
      >
        <SettingsRowContent icon="apple" label="Apple" />
      </SettingsGroup>,
    ),
  );
  expect(screen.getByText('Apple').parent!.parent).toHaveStyle({
    paddingVertical: 11,
  });
  expect(
    screen.getByText('Turn off Apple to log out on this phone.'),
  ).toHaveStyle({ color: navy.settings.footnote, fontSize: 12.5 });
});

it('draws an arrow, not a chevron, for a link that leaves JustGO (S1)', async () => {
  const screen = await render(
    <SettingsRowContent icon="help" label="Get help" trailing="external" />,
  );
  const paths = screen.container
    .queryAll((node) => node.type === 'Path')
    .map((path) => path.props.d);
  expect(paths).toContain('M8 16L16.5 7.5M9.5 7.5h7v7');
  expect(paths).not.toContain('M9 5l7 7-7 7');
});
