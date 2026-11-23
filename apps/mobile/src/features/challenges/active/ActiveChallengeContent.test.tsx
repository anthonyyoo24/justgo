import { fireEvent, render, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { AccountRepository } from '../../../data/activity/repository';
import {
  AppearanceContext,
  type AppearancePreferences,
} from '../../../platform/appearance/appearance';
import { themes } from '../../../theme/palettes';
import {
  MemoryStorage,
  card,
  input,
  owner,
  today,
  zone,
} from '../../../../test-support/journal';
import { ActiveChallengeContent } from './ActiveChallengeContent';

let mockActivityState: ReturnType<
  AccountRepository['store']['getState']
> | null = null;
jest.mock('../../../app-support/providers/AppProvider', () => ({
  useActivityState: () => ({ repository: null, state: mockActivityState }),
}));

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
const repositories: AccountRepository[] = [];
afterEach(() => {
  jest.restoreAllMocks();
  mockActivityState = null;
  repositories.forEach((r) => r.dispose());
  repositories.length = 0;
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
  // The AC1 card draws no images, so nothing else holds the reveal.
  expect(screen.getByTestId('active-challenge-card')).toBeTruthy();
  expect(ready).not.toHaveBeenCalled();
  const surface = screen.getByTestId('active-challenge-surface');
  await fireEvent(surface, 'layout');
  expect(ready).toHaveBeenCalledTimes(1);
  await fireEvent(surface, 'layout');
  expect(ready).toHaveBeenCalledTimes(1);
  await screen.unmount();
});

it('shows the streak from saved history on the navy surface', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  const repo = new AccountRepository({
    accountId: owner,
    storage: new MemoryStorage(),
    today,
    timeZone: zone,
  });
  repositories.push(repo);
  repo.setEnvironment({ active: true, online: false });
  await repo.hydrate();
  await repo.complete(
    { ...input(1), startedAt: '2026-10-04T14:00:00.000Z' },
    card,
  );
  mockActivityState = repo.store.getState();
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
  expect(
    screen.getByText('Finish it to make your streak 2 days.'),
  ).toBeTruthy();
  const surface = screen.getByTestId('active-challenge-surface');
  expect(StyleSheet.flatten(surface.props.style).backgroundColor).toBe(
    themes.dark.colors.background,
  );
  // The surface paints the ground and AC1's bloom under its inset padding, so
  // the challenge layout inside it stays see-through.
  expect(
    StyleSheet.flatten(
      screen.getByTestId('challenge-screen-surface').props.style,
    ).backgroundColor,
  ).toBeUndefined();
  const hidden = { includeHiddenElements: true };
  expect(within(surface).getAllByTestId('screen-ground', hidden)).toHaveLength(
    1,
  );
  expect(
    StyleSheet.flatten(
      within(surface).getByTestId('screen-ground-bloom', hidden).props.style,
    ),
  ).toMatchObject({ top: 70, height: 420 });
  await screen.unmount();
});
