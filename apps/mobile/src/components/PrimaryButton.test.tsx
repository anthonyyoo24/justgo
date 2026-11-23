import { fireEvent, render, within } from '@testing-library/react-native';
import { PrimaryButton } from './PrimaryButton';
import { themes } from '../theme/palettes';
import { AppearanceContext } from '../platform/appearance/appearance';

it('replaces visible text with one spinner while preserving the button name and blocking duplicate presses', async () => {
  const onPress = jest.fn();
  const screen = await render(
    <PrimaryButton label="Review transfer" onPress={onPress} />,
  );
  expect(screen.getByText('Review transfer')).toBeTruthy();
  await screen.rerender(
    <PrimaryButton label="Review transfer" onPress={onPress} busy />,
  );
  const button = screen.getByRole('button', { name: 'Review transfer' });
  expect(button).toBeDisabled();
  expect(button.props.accessibilityState.busy).toBe(true);
  expect(within(button).getAllByRole('progressbar')).toHaveLength(1);
  expect(
    within(button).getByRole('progressbar', {
      name: 'Review transfer in progress',
    }),
  ).toBeTruthy();
  expect(screen.queryByText('Review transfer')).toBeNull();
  await fireEvent.press(button);
  expect(onPress).not.toHaveBeenCalled();

  await screen.rerender(
    <PrimaryButton label="Review transfer" onPress={onPress} />,
  );
  expect(screen.queryByRole('progressbar')).toBeNull();
  expect(screen.getByText('Review transfer')).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Review transfer' }),
  );
  expect(onPress).toHaveBeenCalledTimes(1);
});

it('retains the label without a spinner when disabled for a reason other than loading', async () => {
  const onPress = jest.fn();
  const screen = await render(
    <PrimaryButton label="Recover with key" onPress={onPress} disabled />,
  );
  expect(screen.getByText('Recover with key')).toBeTruthy();
  expect(screen.queryByRole('progressbar')).toBeNull();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Recover with key' }),
  );
  expect(onPress).not.toHaveBeenCalled();
});

it.each([
  {
    appearance: 'dark' as const,
    fill: '#FCE1CB',
    lip: '#DDAF8A',
    text: '#102C49',
  },
  {
    appearance: 'light' as const,
    fill: '#142F46',
    lip: '#0D2539',
    text: '#F9EFE8',
  },
])(
  'draws the $appearance pill on a 4 point lip with an Inter semibold 16 label, as boards R1 and R3 do',
  async ({ appearance, fill, lip, text }) => {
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
        <PrimaryButton label="Save Reflection" onPress={() => {}} />
      </AppearanceContext.Provider>,
    );
    expect(screen.getByRole('button', { name: 'Save Reflection' })).toHaveStyle(
      {
        backgroundColor: fill,
        boxShadow: `0px 4px 0px ${lip}`,
        minHeight: 54,
      },
    );
    expect(screen.getByText('Save Reflection')).toHaveStyle({
      color: text,
      fontFamily: 'Inter_600SemiBold',
    });
  },
);

it('fills with the navy primary role and labels with onPrimary', async () => {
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
      <PrimaryButton label="Continue" onPress={() => {}} />
    </AppearanceContext.Provider>,
  );
  expect(screen.getByRole('button', { name: 'Continue' })).toHaveStyle({
    backgroundColor: navy.primary,
  });
  expect(screen.getByText('Continue')).toHaveStyle({ color: navy.onPrimary });
});
