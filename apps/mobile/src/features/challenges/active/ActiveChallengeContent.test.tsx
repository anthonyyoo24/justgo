import { fireEvent, render, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Platform, StyleSheet } from 'react-native';
import {
  AppearanceContext,
  type AppearancePreferences,
} from '../../../platform/appearance/appearance';
import { themes } from '../../../theme/palettes';
import { card, zone } from '../../../../test-support/journal';
import { ActiveChallengeContent } from './ActiveChallengeContent';

jest.mock('react-native-gesture-handler', () => ({ Gesture: {} }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
}));
jest.mock('react-native-worklets', () => ({}));
jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('../../../app-support/saving/SavingFeedback', () => ({
  SavingSheetSurface: () => null,
}));
afterEach(() => {
  jest.restoreAllMocks();
});

it('reports readiness once, after native layout', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  const ready = jest.fn();
  const screen = await render(
    <ActiveChallengeContent
      start={{
        card,
        startedAt: new Date().toISOString(),
        startTimeZone: 'UTC',
        turn: 0,
      }}
      insets={{ top: 62, bottom: 34, left: 0, right: 0 }}
      error=""
      saving={false}
      completed={false}
      completionStarted={false}
      savingVisible={false}
      finish={jest.fn(async () => {})}
      onVisualReady={ready}
    />,
  );
  // The AC1N prompt band draws no images, so nothing else holds the reveal.
  expect(screen.getByTestId('active-challenge-card')).toBeTruthy();
  expect(ready).not.toHaveBeenCalled();
  const surface = screen.getByTestId('active-challenge-surface');
  await fireEvent(surface, 'layout');
  expect(ready).toHaveBeenCalledTimes(1);
  await fireEvent(surface, 'layout');
  expect(ready).toHaveBeenCalledTimes(1);
  await screen.unmount();
});

it('draws board AC1N on the navy surface with a heading only screen readers get', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  const navy: AppearancePreferences = {
    ...themes.dark,
    loading: false,
    saving: false,
    error: null,
    setAppearance: async () => {},
  };
  const screen = await render(
    <ActiveChallengeContent
      start={{
        card,
        startedAt: new Date().toISOString(),
        startTimeZone: zone,
        turn: 0,
      }}
      insets={{ top: 62, bottom: 34, left: 0, right: 0 }}
      error=""
      saving={false}
      completed={false}
      completionStarted={false}
      savingVisible={false}
      finish={jest.fn(async () => {})}
    />,
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <AppearanceContext.Provider value={navy}>
          {children}
        </AppearanceContext.Provider>
      ),
    },
  );
  // Board AC1N keeps its title for screen readers and draws no streak line.
  const heading = screen.getByRole('header', { name: 'Active opener' });
  expect(StyleSheet.flatten(heading.props.style)).toMatchObject({
    position: 'absolute',
    width: 1,
    height: 1,
    overflow: 'hidden',
  });
  expect(screen.queryByText(/challenge/i)).toBeNull();
  expect(screen.queryByText(/streak/i)).toBeNull();
  expect(screen.queryByLabelText('Settings')).toBeNull();
  const surface = screen.getByTestId('active-challenge-surface');
  expect(StyleSheet.flatten(surface.props.style).backgroundColor).toBe(
    themes.dark.colors.background,
  );
  // The surface paints the ground and AC1N's bloom under its inset padding,
  // so the opener layout inside it stays see-through.
  expect(
    StyleSheet.flatten(
      screen.getByTestId('challenge-screen-surface').props.style,
    ).backgroundColor,
  ).toBeUndefined();
  const hidden = { includeHiddenElements: true };
  expect(within(surface).getAllByTestId('screen-ground', hidden)).toHaveLength(
    1,
  );
  // AC1N's bloom starts 8 below the status bar's top edge, 42 in its frame.
  expect(
    StyleSheet.flatten(
      within(surface).getByTestId('screen-ground-bloom', hidden).props.style,
    ),
  ).toMatchObject({ top: 42, height: 420 });
  await screen.unmount();
});
