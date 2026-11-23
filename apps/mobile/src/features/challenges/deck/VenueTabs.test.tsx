import { fireEvent, render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { themes } from '../../../theme/palettes';
import { AppearanceContext } from '../../../platform/appearance/appearance';
import { selectedPillOffset, VenueTabs } from './VenueTabs';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../../test-support/svg'),
);

it('keeps differently sized selected pills fully visible while scrolling the row', () => {
  expect(selectedPillOffset({ x: 0, width: 88 }, 320, 700)).toBe(0);
  expect(selectedPillOffset({ x: 260, width: 86 }, 320, 700)).toBe(143);
  expect(selectedPillOffset({ x: 555, width: 130 }, 320, 700)).toBe(380);
});

it('leaves clearance above and below the pill border inside the scroll viewport', async () => {
  const screen = await render(
    <VenueTabs selected="streets" onSelect={() => {}} />,
  );
  const row = screen.getByTestId('venue-tabs-scroll');
  const viewport = StyleSheet.flatten(row.props.style);
  const content = StyleSheet.flatten(row.props.contentContainerStyle);
  const touch = StyleSheet.flatten(
    screen.getByRole('tab', { name: 'Streets' }).props.style,
  );
  expect(content.paddingVertical).toBeGreaterThanOrEqual(4);
  expect(viewport.height - touch.minHeight).toBeGreaterThanOrEqual(
    2 * content.paddingVertical,
  );
});

it('sizes each pill as boards A5 and A6 do on a 390pt screen', async () => {
  const screen = await render(
    <VenueTabs selected="streets" onSelect={() => {}} />,
  );
  const pill = screen
    .getByRole('tab', { name: 'Cafe' })
    .queryAll((node) => node.type === 'View')
    .map((node) => StyleSheet.flatten(node.props.style))
    .find((style) => style?.paddingHorizontal !== undefined)!;
  expect(pill.paddingHorizontal).toBeCloseTo(16);
  expect(
    StyleSheet.flatten(screen.getByText('Cafe').props.style).fontSize,
  ).toBeCloseTo(12.5);
});

it('draws the footprints for Streets in the pill color', async () => {
  const screen = await render(
    <VenueTabs selected="streets" onSelect={() => {}} />,
  );
  const footprints = () =>
    screen
      .getByRole('tab', { name: 'Streets' })
      .queryAll((node) => node.type === 'Path')[0]!.props;
  expect(footprints()).toMatchObject({
    d: 'M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0ZM20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0ZM16 17h4M4 13h4',
    stroke: themes.dark.colors.onPrimary,
    strokeWidth: 1.7,
    fill: 'none',
  });
  await screen.rerender(<VenueTabs selected="park" onSelect={() => {}} />);
  expect(footprints().stroke).toBe(themes.dark.colors.text);
  expect(
    screen
      .getByRole('tab', { name: 'Park' })
      .queryAll((node) => node.type === 'Path')[0]!.props.d,
  ).toBe(
    'M12 22V7m0 8c-8 1-11-6-7-8 0-6 7-8 9-3 6-2 9 6 4 8 0 3-3 4-6 3ZM5 22h14',
  );
});

it('keeps all six venues selectable and exposes the selected venue to assistive technology', async () => {
  const select = jest.fn();
  const screen = await render(<VenueTabs selected="gym" onSelect={select} />);
  expect(screen.getAllByRole('tab')).toHaveLength(6);
  expect(
    screen.getByRole('tab', { name: 'Gym' }).props.accessibilityState.selected,
  ).toBe(true);
  await fireEvent.press(screen.getByRole('tab', { name: 'Bars & Clubs' }));
  expect(select).toHaveBeenCalledWith('bars');
  await screen.rerender(<VenueTabs selected="bars" onSelect={select} />);
  expect(
    screen.getByRole('tab', { name: 'Gym' }).props.accessibilityState.selected,
  ).toBe(false);
  expect(
    screen.getByRole('tab', { name: 'Bars & Clubs' }).props.accessibilityState
      .selected,
  ).toBe(true);
});
it('prevents switching venues during an in-flight challenge action', async () => {
  const select = jest.fn();
  const screen = await render(
    <VenueTabs selected="cafe" disabled onSelect={select} />,
  );
  for (const tab of screen.getAllByRole('tab')) {
    expect(tab).toBeDisabled();
    await fireEvent.press(tab);
  }
  expect(select).not.toHaveBeenCalled();
});

it.each([
  ['light', '#E0D2C5'],
  ['dark', 'rgba(249, 239, 232, 0.22)'],
] as const)(
  'fills only the selected %s pill with the primary role',
  async (appearance, outline) => {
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
        <VenueTabs selected="park" onSelect={() => {}} />
      </AppearanceContext.Provider>,
    );
    const pill = (name: string) => {
      const node = screen.getByRole('tab', { name }).children[0];
      if (!node || typeof node === 'string') throw new Error('No pill');
      return StyleSheet.flatten(node.props.style);
    };
    expect(pill('Park')).toMatchObject({
      backgroundColor: theme.primary,
      borderColor: theme.primary,
    });
    // Boards A5 and A6: a pale face with a tan edge in cream, an outline in
    // navy a shade quieter than Skip's, on full pills.
    expect(pill('Cafe')).toMatchObject({
      backgroundColor: theme.secondary,
      borderColor: outline,
      borderWidth: 1.5,
      borderRadius: 999,
    });
    expect(screen.getByText('Park')).toHaveStyle({ color: theme.onPrimary });
    expect(screen.getByText('Cafe')).toHaveStyle({ color: theme.text });
  },
);
