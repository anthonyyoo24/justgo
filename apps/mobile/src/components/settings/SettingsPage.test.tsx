import { render } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { SettingsPage } from './SettingsPage';
import { AppearanceContext } from '../../platform/appearance/appearance';
import { themes, type Appearance } from '../../theme/palettes';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../test-support/svg'),
);
jest.mock('expo-router', () => ({
  useRouter: () => ({ canGoBack: () => true, back: jest.fn() }),
}));

const hidden = { includeHiddenElements: true };

function draw(appearance: Appearance, titleHidden?: boolean) {
  return render(
    <AppearanceContext.Provider
      value={{
        ...themes[appearance],
        loading: false,
        saving: false,
        error: null,
        setAppearance: async () => {},
      }}
    >
      <SettingsPage title="Settings" {...(titleHidden ? { titleHidden } : {})}>
        <Text>Row</Text>
      </SettingsPage>
    </AppearanceContext.Provider>,
  );
}

it('keeps a hidden title as the screen heading, drawn nowhere, and lifts the content 12pt', async () => {
  const screen = await draw('dark', true);
  const title = StyleSheet.flatten(
    screen.getByRole('header', { name: 'Settings' }).props.style,
  );
  expect(title).toMatchObject({
    position: 'absolute',
    width: 1,
    height: 1,
    overflow: 'hidden',
    color: 'transparent',
  });
  expect(screen.getByRole('button', { name: 'Back' })).toBeEnabled();
  expect(screen.getByTestId('settings-page-content')).toHaveStyle({
    paddingTop: 10,
  });
});

it('draws the title and keeps the content 22pt under it by default', async () => {
  const screen = await draw('dark');
  const title = StyleSheet.flatten(
    screen.getByRole('header', { name: 'Settings' }).props.style,
  );
  expect(title).toMatchObject({ color: themes.dark.colors.text });
  expect(title.position).toBeUndefined();
  expect(screen.getByTestId('settings-page-content')).toHaveStyle({
    paddingTop: 22,
  });
});

it.each([
  // Boards S1C, U1C and V1C light the cream top with 75% of #F4B98C to 62%.
  ['light', '#F4B98C', 0.75],
  ['dark', '#FCE1CB', 0.3],
] as const)(
  'paints the %s settings glow its boards draw',
  async (appearance, color, alpha) => {
    const screen = await draw(appearance);
    const fill = screen.getByTestId('screen-ground-glow', hidden).props
      .fill as string;
    const id = /^url\(#(.+)\)$/.exec(fill)![1];
    const glow = screen.container.queryAll((node) => node.props.id === id)[0]!;
    expect(
      glow
        .queryAll((node) => node.type === 'Stop')
        .map((stop) => [
          Number(stop.props.offset),
          stop.props.stopColor,
          stop.props.stopOpacity,
        ]),
    ).toEqual([
      [0, color, alpha],
      [0.62, color, 0],
    ]);
  },
);
