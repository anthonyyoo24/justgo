import * as Notifications from 'expo-notifications';
import { createLocalNotifications } from './local-notifications';

jest.mock('expo-notifications', () => ({
  IosAuthorizationStatus: {
    NOT_DETERMINED: 0,
    DENIED: 1,
    AUTHORIZED: 2,
    PROVISIONAL: 3,
    EPHEMERAL: 4,
  },
  SchedulableTriggerInputTypes: { DATE: 'date', DAILY: 'daily' },
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
}));

const mocked = jest.mocked(Notifications);
const status = (ios: number, root: 'granted' | 'denied' | 'undetermined') =>
  ({
    status: root,
    granted: root === 'granted',
    canAskAgain: root === 'undetermined',
    expires: 'never',
    ios: { status: ios },
  }) as unknown as Notifications.NotificationPermissionsStatus;

describe('createLocalNotifications', () => {
  it('shows a reminder that arrives while the app is open', async () => {
    createLocalNotifications();
    const handler = mocked.setNotificationHandler.mock.calls[0]?.[0];
    await expect(
      handler?.handleNotification(
        {} as Parameters<NonNullable<typeof handler>['handleNotification']>[0],
      ),
    ).resolves.toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    });
  });

  it.each([
    [0, 'undetermined', 'undetermined'],
    [1, 'denied', 'denied'],
    [2, 'granted', 'granted'],
    [3, 'granted', 'provisional'],
    [4, 'granted', 'granted'],
  ] as const)('reads iOS status %s as %s', async (ios, root, expected) => {
    mocked.getPermissionsAsync.mockResolvedValue(status(ios, root));
    await expect(createLocalNotifications()?.permission()).resolves.toBe(
      expected,
    );
  });

  it('asks for alerts and sound without a badge or provisional delivery', async () => {
    mocked.requestPermissionsAsync.mockResolvedValue(status(2, 'granted'));
    await expect(createLocalNotifications()?.requestPermission()).resolves.toBe(
      'granted',
    );
    expect(mocked.requestPermissionsAsync).toHaveBeenCalledWith({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    });
  });

  it('schedules a local date trigger under a fixed identifier', async () => {
    const date = Date.parse('2026-12-08T09:00:00.000Z');
    await createLocalNotifications()?.schedule({
      id: 'justgo.trial-reminder',
      title: 'Title',
      body: 'Body',
      date,
      data: { kind: 'trial-reminder' },
    });
    expect(mocked.scheduleNotificationAsync).toHaveBeenCalledWith({
      identifier: 'justgo.trial-reminder',
      content: {
        title: 'Title',
        body: 'Body',
        data: { kind: 'trial-reminder' },
        sound: 'default',
      },
      trigger: { type: 'date', date },
    });
  });

  it('schedules a daily trigger at a local hour and minute', async () => {
    await createLocalNotifications()?.scheduleDaily({
      id: 'justgo.daily-reminder.midday',
      title: 'Title',
      body: 'Body',
      hour: 12,
      minute: 30,
      data: { kind: 'daily-reminder' },
    });
    expect(mocked.scheduleNotificationAsync).toHaveBeenCalledWith({
      identifier: 'justgo.daily-reminder.midday',
      content: {
        title: 'Title',
        body: 'Body',
        data: { kind: 'daily-reminder' },
        sound: 'default',
      },
      trigger: { type: 'daily', hour: 12, minute: 30 },
    });
  });

  it('lists scheduled requests by identifier and data', async () => {
    mocked.getAllScheduledNotificationsAsync.mockResolvedValue([
      {
        identifier: 'justgo.trial-reminder',
        content: { data: { owner: 'a' } },
        trigger: null,
      },
    ] as unknown as Notifications.NotificationRequest[]);
    await expect(createLocalNotifications()?.scheduled()).resolves.toEqual([
      { id: 'justgo.trial-reminder', data: { owner: 'a' } },
    ]);
  });
});
