import { render } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { ChallengeLayout } from './ChallengeLayout';
import { themes } from '../../theme/palettes';
import { AppearanceContext } from '../../platform/appearance/appearance';
import { stopPaint } from '../../theme/stop-paint';

jest.mock('expo-router', () => ({ Link: () => null }));

it('uses the theme background (navy by default) as the challenge screen surface', async () => {
  const screen = await render(
    <ChallengeLayout title="Find a challenge">
      <Text>Card area</Text>
    </ChallengeLayout>,
  );
  const surface = StyleSheet.flatten(
    screen.getByTestId('challenge-screen-surface').props.style,
  ).backgroundColor;
  expect(surface).toBe(themes.dark.colors.background);
});

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../test-support/svg'),
);

it.each(['light', 'dark'] as const)(
  'draws the %s board ground behind every challenge screen',
  async (appearance) => {
    const theme = themes[appearance].colors;
    const screen = await render(
      <AppearanceContext.Provider
        value={{
          ...themes[appearance],
          loading: false,
          saving: false,
          error: null,
          setAppearance: async () => {},
        }}
      >
        <ChallengeLayout title="Active challenge">
          <Text>Card area</Text>
        </ChallengeLayout>
      </AppearanceContext.Provider>,
    );
    const stops = (type: string) =>
      screen.container
        .queryAll((node) => node.type === type)
        .flatMap((gradient) =>
          gradient.children.map((stop) =>
            typeof stop === 'string'
              ? stop
              : {
                  stopColor: stop.props.stopColor,
                  stopOpacity: stop.props.stopOpacity,
                },
          ),
        );
    // Boards A5, A6, AC1, R1 and R3 share this gradient and its top glow.
    expect(stops('LinearGradient')).toEqual(
      theme.backgroundGradient.map((color) => stopPaint(color)),
    );
    expect(stops('RadialGradient')).toEqual([
      stopPaint(theme.backgroundGlow),
      stopPaint(theme.backgroundGlow, 0),
    ]);
  },
);

// The floating tab bar covers the bottom 94 points of a tab screen.
it.each([
  { fillContent: false, paddingBottom: 16 + 94 },
  { fillContent: true, paddingBottom: 94 },
])(
  'keeps content clear of the tab bar with fillContent $fillContent',
  async ({ fillContent, paddingBottom }) => {
    const screen = await render(
      <ChallengeLayout
        title="Find a challenge"
        fillContent={fillContent}
        bottomSpace={94}
      >
        <Text>Card area</Text>
      </ChallengeLayout>,
    );
    expect(screen.getByTestId('challenge-screen-content')).toHaveStyle({
      paddingBottom,
    });
  },
);

it('adds no bottom space by default', async () => {
  const screen = await render(
    <ChallengeLayout title="Find a challenge" fillContent>
      <Text>Card area</Text>
    </ChallengeLayout>,
  );
  expect(screen.getByTestId('challenge-screen-content')).toHaveStyle({
    paddingBottom: 0,
  });
});
