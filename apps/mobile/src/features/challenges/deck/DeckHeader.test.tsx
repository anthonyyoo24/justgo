import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { DeckHeader } from './DeckHeader';

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../test-support/svg'),
);

it('gives each mounted header its own flame gradient id', async () => {
  // Expo web keeps an inactive screen's header in the DOM beside the active one.
  const screen = await render(
    <>
      <DeckHeader title="Find a challenge" streak={5} scale={1.2} />
      <DeckHeader title="Find a challenge" streak={1} scale={1.2} />
    </>,
  );
  const ids = screen.container
    .queryAll((node) => node.type === 'LinearGradient')
    .map((node) => node.props.id as string);
  expect(ids).toHaveLength(2);
  expect(new Set(ids).size).toBe(2);
  const fills = screen.container
    .queryAll(
      (node) =>
        node.type === 'Path' && String(node.props.fill).startsWith('url(#'),
    )
    .map((node) => node.props.fill as string);
  expect(fills).toEqual(ids.map((id) => `url(#${id})`));
});

it('draws the 22px flame and sets the gear flush right, as boards A5 and A6 do', async () => {
  const screen = await render(
    <DeckHeader title="Find a challenge" streak={5} scale={1.2} />,
  );
  const hidden = { includeHiddenElements: true };
  expect(screen.getByTestId('streak-flame', hidden).props).toMatchObject({
    width: 22,
    height: 22,
  });
  const link = screen.getByRole('link', { name: 'Open Settings' });
  expect(StyleSheet.flatten(link.props.style)).toMatchObject({
    width: 44,
    height: 44,
    alignItems: 'flex-end',
  });
  expect(screen.getByTestId('settings-gear', hidden).props).toMatchObject({
    width: 24,
    height: 24,
  });
});
it("keeps the streak chip 62pt wide and the title at the boards' tracking", async () => {
  const screen = await render(
    <DeckHeader title="Find a challenge" streak={1} scale={1.2} />,
  );
  // A5 and A6 draw a 62pt chip even for a one-digit streak, and a 21pt title
  // tracked -0.3pt.
  expect(
    StyleSheet.flatten(screen.getByTestId('streak-chip').props.style),
  ).toMatchObject({ minWidth: 62 });
  const title = StyleSheet.flatten(
    screen.getByRole('header', { name: 'Find a challenge' }).props.style,
  );
  expect(title.fontSize).toBeCloseTo(21);
  expect(title.letterSpacing).toBeCloseTo(-0.3);
});

it('lifts the header row so the chip centers 25 down, as boards A5 and A6 do', async () => {
  const screen = await render(
    <DeckHeader title="Find a challenge" streak={5} scale={1.2} />,
  );
  expect(screen.getByTestId('streak-chip').parent!.parent).toHaveStyle({
    minHeight: 44,
    marginTop: -1,
    marginBottom: 1,
  });
});
