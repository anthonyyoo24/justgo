import {
  IosAuthorizationStatus,
  SchedulableTriggerInputTypes,
  cancelScheduledNotificationAsync,
  getAllScheduledNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationHandler,
  type NotificationPermissionsStatus,
} from 'expo-notifications';
import type {
  LocalNotifications,
  ReminderPermission,
} from './local-notifications.types';

export type * from './local-notifications.types';

function permissionOf(
  status: NotificationPermissionsStatus,
): ReminderPermission {
  // Expo's docs read iOS authorization from `ios.status`, not the root status.
  const ios = status.ios?.status;
  if (ios === IosAuthorizationStatus.PROVISIONAL) return 'provisional';
  if (
    ios === IosAuthorizationStatus.AUTHORIZED ||
    ios === IosAuthorizationStatus.EPHEMERAL
  )
    return 'granted';
  if (ios === IosAuthorizationStatus.DENIED) return 'denied';
  if (ios === IosAuthorizationStatus.NOT_DETERMINED) return 'undetermined';
  if (status.granted) return 'granted';
  return status.status === 'denied' ? 'denied' : 'undetermined';
}

/**
 * Local notifications on the phone. Nothing here registers for push or sends
 * anything off the phone: the app config turns remote notifications off.
 */
export function createLocalNotifications(): LocalNotifications | null {
  // Show a reminder that arrives while JustGO is open, as iOS would outside it.
  setNotificationHandler({
    handleNotification: () =>
      Promise.resolve({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
  });
  return {
    permission: async () => permissionOf(await getPermissionsAsync()),
    requestPermission: async () =>
      permissionOf(
        await requestPermissionsAsync({
          ios: { allowAlert: true, allowSound: true, allowBadge: false },
        }),
      ),
    scheduled: async () =>
      (await getAllScheduledNotificationsAsync()).map((request) => ({
        id: request.identifier,
        data: request.content.data ?? {},
      })),
    schedule: async ({ id, title, body, date, data }) => {
      await scheduleNotificationAsync({
        identifier: id,
        content: { title, body, data, sound: 'default' },
        trigger: { type: SchedulableTriggerInputTypes.DATE, date },
      });
    },
    scheduleDaily: async ({ id, title, body, hour, minute, data }) => {
      await scheduleNotificationAsync({
        identifier: id,
        content: { title, body, data, sound: 'default' },
        trigger: { type: SchedulableTriggerInputTypes.DAILY, hour, minute },
      });
    },
    cancel: (id) => cancelScheduledNotificationAsync(id),
  };
}
