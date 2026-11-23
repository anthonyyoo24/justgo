import { fireEvent, render } from '@testing-library/react-native';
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

it.each(['load', 'error'])(
  'waits for native layout and both decorative assets before reporting readiness (%s)',
  async (outcome) => {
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
    const art = screen.getByTestId('challenge-illustration', {
      includeHiddenElements: true,
    });
    const texture = screen.getByTestId('challenge-paper-texture', {
      includeHiddenElements: true,
    });
    await fireEvent(art, outcome);
    await fireEvent(texture, outcome);
    expect(ready).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId('active-challenge-surface'), 'layout');
    expect(ready).toHaveBeenCalledTimes(1);
    await fireEvent(art, outcome);
    expect(ready).toHaveBeenCalledTimes(1);
    await screen.unmount();
  },
);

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
  for (const id of ['active-challenge-surface', 'challenge-screen-surface'])
    expect(
      StyleSheet.flatten(screen.getByTestId(id).props.style).backgroundColor,
    ).toBe(themes.dark.colors.background);
  await screen.unmount();
});
