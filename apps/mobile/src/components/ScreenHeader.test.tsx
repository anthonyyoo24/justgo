import { fireEvent, render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { ScreenHeader } from './ScreenHeader';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  Link: ({ children, href }: { children: ReactElement; href: string }) =>
    require('react').cloneElement(children, {
      onPress: () => mockNavigate(href),
    }),
}));

it.each([1, 1.2])(
  'keeps Settings accessible at header scale %s',
  async (scale) => {
    mockNavigate.mockClear();
    const screen = await render(
      <ScreenHeader title="Progress" scale={scale} />,
    );
    expect(screen.getByRole('header', { name: 'Progress' })).toBeTruthy();
    const settings = screen.getByRole('link', { name: 'Open Settings' });
    const hitArea = StyleSheet.flatten(settings.props.style);
    expect(hitArea.width).toBeGreaterThanOrEqual(44);
    expect(hitArea.height).toBeGreaterThanOrEqual(44);
    await fireEvent.press(settings);
    expect(mockNavigate).toHaveBeenCalledWith('/settings');
  },
);

it('draws the title 21pt and tracked -0.3pt on a 390pt screen, as the boards do', async () => {
  const screen = await render(<ScreenHeader title="Progress" scale={1.2} />);
  const title = StyleSheet.flatten(
    screen.getByRole('header', { name: 'Progress' }).props.style,
  );
  expect(title.fontSize).toBeCloseTo(21);
  expect(title.letterSpacing).toBeCloseTo(-0.3);
});

it('lifts the title row so the title centers 19.5 down, as the boards draw it', async () => {
  const screen = await render(<ScreenHeader title="Progress" scale={1.2} />);
  const row = screen.getByRole('header', { name: 'Progress' }).parent!;
  expect(row).toHaveStyle({
    minHeight: 44,
    marginTop: -6.5,
    marginBottom: 6.5,
  });
});
