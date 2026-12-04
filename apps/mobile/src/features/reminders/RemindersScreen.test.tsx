import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Linking, Platform } from 'react-native';
import RemindersRoute from '../../app/reminders';
import {
  DailyReminders,
  dailyRemindersKey,
  suggestedDailyReminders,
} from '../../app-support/notifications/daily-reminders';
import type {
  LocalNotifications,
  ReminderPermission,
  ScheduledNotification,
} from '../../app-support/notifications/local-notifications.types';
import { defaultAppearance, themes } from '../../theme/palettes';
import { SettingsRemindersRow } from './SettingsRemindersRow';

jest.mock('react-native-svg', () =>
  jest.requireActual('../../../test-support/svg'),
);
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native') as typeof import('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 47, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('../../platform/motion/motion', () => ({
  useReduceMotion: () => true,
}));
const mockRuntime: { dailyReminders: DailyReminders | null } = {
  dailyReminders: null,
};
jest.mock('../../app-support/providers/AppProvider', () => ({
  useRuntime: () => mockRuntime,
}));
jest.mock('expo-router', () => {
  const { Text } = require('react-native') as typeof import('react-native');
  return {
    useRouter: () => ({ canGoBack: () => true, back: jest.fn() }),
    Redirect: ({ href }: { href: string }) => <Text>Redirect: {href}</Text>,
    // SettingsActionRow wraps its own link-role row in `<Link asChild>`.
    Link: ({ children }: { children: ReactNode }) => children,
  };
});

function device(permission: ReminderPermission = 'granted') {
  const scheduled = new Map<
    string,
    ScheduledNotification & { hour: number; minute: number }
  >();
  const state = { permission };
  const notifications: LocalNotifications = {
    permission: () => Promise.resolve(state.permission),
    requestPermission: () => Promise.resolve(state.permission),
    scheduled: () => Promise.resolve([...scheduled.values()]),
    schedule: () => Promise.resolve(),
    scheduleDaily: ({ id, data, hour, minute }) => {
      scheduled.set(id, { id, data, hour, minute });
      return Promise.resolve();
    },
    cancel: (id) => {
      scheduled.delete(id);
      return Promise.resolve();
    },
  };
  return { notifications, scheduled, state };
}

function memoryStorage(saved?: string) {
  const items = new Map<string, string>();
  if (saved) items.set(dailyRemindersKey, saved);
  return {
    getItem: (key: string) => Promise.resolve(items.get(key) ?? null),
    setItem: (key: string, value: string) => {
      items.set(key, value);
      return Promise.resolve();
    },
  };
}

async function open(notifications: LocalNotifications | null, saved?: string) {
  const reminders = new DailyReminders({
    notifications,
    storage: memoryStorage(saved),
  });
  mockRuntime.dailyReminders = reminders;
  reminders.start();
  await act(() => reminders.refresh());
  await render(<RemindersRoute />);
  return reminders;
}

const times = (map: Map<string, { hour: number; minute: number }>) =>
  [...map.entries()].map(([id, { hour, minute }]) => `${id} ${hour}:${minute}`);

afterEach(() => {
  mockRuntime.dailyReminders = null;
});

describe('Reminders', () => {
  it('sends the route back to Settings and hides the row while onboarding is off', async () => {
    await render(<RemindersRoute />);
    expect(screen.getByText('Redirect: /settings')).toBeTruthy();
    await render(<SettingsRemindersRow />);
    expect(screen.queryByRole('link', { name: 'Reminders' })).toBeNull();
  });

  it('shows the Settings row with onboarding on', async () => {
    mockRuntime.dailyReminders = new DailyReminders({
      notifications: null,
      storage: memoryStorage(),
    });
    await render(<SettingsRemindersRow />);
    expect(screen.getByRole('link', { name: 'Reminders' })).toBeTruthy();
  });

  it('shows every reminder off before anyone saves, and a switch turns one on', async () => {
    const phone = device();
    await open(phone.notifications);
    for (const name of ['Morning', 'Midday', 'Evening'])
      expect(
        screen.getByRole('switch', { name: `${name} reminder` }),
      ).not.toBeChecked();
    expect(
      screen.getByRole('button', { name: 'Midday time, 12:30 PM' }),
    ).toBeTruthy();
    await fireEvent.press(
      screen.getByRole('switch', { name: 'Evening reminder' }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole('switch', { name: 'Evening reminder' }),
      ).toBeChecked();
    });
    expect(times(phone.scheduled)).toEqual([
      'justgo.daily-reminder.evening 19:0',
    ]);
  });

  it('toggles a switch on Space on web', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const phone = device();
    await open(phone.notifications);
    const morning = () =>
      screen.getByRole('switch', { name: 'Morning reminder' });
    // `webSwitchProps` gives web its `aria-checked` (switch-props.test.ts).
    expect(morning()).not.toBeChecked();
    const preventDefault = jest.fn();
    await fireEvent(morning(), 'keyDown', {
      nativeEvent: { key: 'Tab' },
      preventDefault,
    });
    expect(phone.scheduled.size).toBe(0);
    await fireEvent(morning(), 'keyDown', {
      nativeEvent: { key: ' ' },
      preventDefault,
    });
    expect(preventDefault).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(morning()).toBeChecked();
    });
    expect(times(phone.scheduled)).toEqual([
      'justgo.daily-reminder.morning 8:0',
    ]);
  });

  it('saves a time from the sheet and turns that reminder on', async () => {
    const phone = device();
    await open(phone.notifications);
    await fireEvent.press(
      screen.getByRole('button', { name: 'Morning time, 8:00 AM' }),
    );
    const hour = screen.getByRole('adjustable', { name: 'Hour' });
    expect(hour).toHaveAccessibilityValue({ text: '8' });
    await fireEvent(hour, 'accessibilityAction', {
      nativeEvent: { actionName: 'decrement' },
    });
    await fireEvent.press(
      // The minute wheel shows three rows either side of :00, so :03 is in reach.
      screen.getByText('03', { includeHiddenElements: true }),
    );
    await fireEvent(
      screen.getByRole('adjustable', { name: 'AM or PM' }),
      'accessibilityAction',
      { nativeEvent: { actionName: 'increment' } },
    );
    expect(
      screen.getByLabelText('Reminder time, 7:03 PM', { exact: false }),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Morning time, 7:03 PM' }),
      ).toBeTruthy();
    });
    expect(times(phone.scheduled)).toEqual([
      'justgo.daily-reminder.morning 19:3',
    ]);
  });

  it('keeps the old time when the sheet is cancelled', async () => {
    const phone = device();
    await open(phone.notifications, JSON.stringify(suggestedDailyReminders));
    await fireEvent.press(
      screen.getByRole('button', { name: 'Evening time, 7:00 PM' }),
    );
    await fireEvent(
      screen.getByRole('adjustable', { name: 'Hour' }),
      'accessibilityAction',
      { nativeEvent: { actionName: 'increment' } },
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('adjustable', { name: 'Hour' })).toBeNull();
    });
    expect(
      screen.getByRole('button', { name: 'Evening time, 7:00 PM' }),
    ).toBeTruthy();
    expect(times(phone.scheduled)).toEqual([
      'justgo.daily-reminder.morning 8:0',
      'justgo.daily-reminder.evening 19:0',
    ]);
  });

  it('links to iOS Settings when notifications are off there', async () => {
    const openSettings = jest
      .spyOn(Linking, 'openSettings')
      .mockResolvedValue(undefined);
    await open(device('denied').notifications);
    expect(screen.getByText(/off in iOS Settings/)).toBeTruthy();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Open iOS Settings' }),
    );
    expect(openSettings).toHaveBeenCalled();
  });

  it('says reminders live in the iPhone app on web', async () => {
    await open(null);
    expect(
      screen.getByText('Reminders are available in the iPhone app.'),
    ).toBeTruthy();
    expect(screen.queryByText(/off in iOS Settings/)).toBeNull();
  });
  it('draws a failed save in the theme’s error colour, readable on navy', async () => {
    const reminders = new DailyReminders({
      notifications: device().notifications,
      storage: {
        ...memoryStorage(),
        setItem: () => Promise.reject(new Error('disk full')),
      },
    });
    mockRuntime.dailyReminders = reminders;
    reminders.start();
    await act(() => reminders.refresh());
    await render(<RemindersRoute />);
    await fireEvent.press(
      screen.getByRole('switch', { name: 'Morning reminder' }),
    );
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Couldn’t save your reminders. Try again.');
    expect(alert).toHaveStyle({
      color: themes[defaultAppearance].colors.errorText,
    });
  });
});
